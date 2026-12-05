/* =========================================
   NEXUSWEB - MULTI SOLANA WALLET CONNECTION
   Wallet Standard + Phantom + Solflare
========================================= */

document.addEventListener("DOMContentLoaded", async () => {

  // HTML ELEMENTS
  const connectButton = document.getElementById("connectWalletBtn");
  const disconnectButton = document.getElementById("disconnectWalletBtn");
  const walletPicker = document.getElementById("walletPicker");
  const walletList = document.getElementById("walletList");
  const walletStatus = document.getElementById("walletStatus");
  const walletInfo = document.getElementById("walletInfo");
  const walletAddress = document.getElementById("walletAddress");
  const copyWalletButton = document.getElementById("copyWallet");

  if (
    !connectButton ||
    !disconnectButton ||
    !walletPicker ||
    !walletList ||
    !walletStatus ||
    !walletInfo ||
    !walletAddress ||
    !copyWalletButton
  ) {
    console.error("NexusWeb: Wallet HTML elements are missing.");
    return;
  }

  let registry = null;
  let connectedWallet = null;
  let connectedAccount = null;
  let connectedProvider = null;
  let isConnecting = false;

  // Track listeners so they are not registered repeatedly.
  let standardUnsubscribe = null;
  let injectedListeners = [];

  function shortenAddress(address) {
    return address.slice(0, 6) + "..." + address.slice(-6);
  }

  function removeWalletListeners() {
    if (typeof standardUnsubscribe === "function") {
      standardUnsubscribe();
      standardUnsubscribe = null;
    }

    injectedListeners.forEach(({ provider, event, handler }) => {
      if (typeof provider.removeListener === "function") {
        provider.removeListener(event, handler);
      } else if (typeof provider.off === "function") {
        provider.off(event, handler);
      }
    });

    injectedListeners = [];
  }

  function showWallet(name, address, wallet = null, account = null, provider = null) {
    connectedWallet = wallet;
    connectedAccount = account;
    connectedProvider = provider;

    walletAddress.textContent = shortenAddress(address);
    walletInfo.hidden = false;
    walletPicker.hidden = true;

    connectButton.hidden = true;
    disconnectButton.hidden = false;

    walletStatus.textContent = name + " connected successfully!";
  }

  function clearWallet(message = "Wallet disconnected.") {
    removeWalletListeners();

    connectedWallet = null;
    connectedAccount = null;
    connectedProvider = null;

    walletInfo.hidden = true;
    walletAddress.textContent = "";
    walletPicker.hidden = true;

    connectButton.hidden = false;
    disconnectButton.hidden = true;

    walletStatus.textContent = message;
  }

  function isSolanaWallet(wallet) {
    return (
      wallet.chains?.some(chain => chain.startsWith("solana:")) &&
      wallet.features?.["standard:connect"]
    );
  }

  // FIND PHANTOM AND SOLFLARE INJECTED WALLETS
  function getInjectedWallets() {
    const wallets = [];

    const phantom =
      window.phantom?.solana ||
      (window.solana?.isPhantom ? window.solana : null);

    if (phantom?.isPhantom) {
      wallets.push({
        type: "injected",
        name: "Phantom",
        provider: phantom
      });
    }

    const solflare = window.solflare;

    if (solflare?.isSolflare) {
      wallets.push({
        type: "injected",
        name: "Solflare",
        provider: solflare
      });
    }

    return wallets;
  }

  // GET AVAILABLE WALLETS
  function getAvailableWallets() {
    const results = [];

    if (registry) {
      registry.get().forEach(wallet => {
        if (isSolanaWallet(wallet)) {
          results.push({
            type: "standard",
            name: wallet.name,
            wallet
          });
        }
      });
    }

    getInjectedWallets().forEach(item => {
      const alreadyListed = results.some(
        entry => entry.name.toLowerCase() === item.name.toLowerCase()
      );

      if (!alreadyListed) {
        results.push(item);
      }
    });

    return results;
  }

  // PHANTOM MOBILE DEEP LINK
  function openPhantomMobile() {
    const siteUrl = window.location.href;
    const siteOrigin = window.location.origin;

    const phantomLink =
      "https://phantom.app/ul/browse/" +
      encodeURIComponent(siteUrl) +
      "?ref=" + encodeURIComponent(siteOrigin);

    walletStatus.textContent = "Opening Phantom...";

    window.location.href = phantomLink;
  }

  // BUILD WALLET PICKER
  function refreshWallets() {
    walletList.replaceChildren();

    const wallets = getAvailableWallets();

    if (wallets.length === 0) {
      const message = document.createElement("p");
      message.textContent =
        "No compatible Solana wallets detected. Install a wallet or open this site inside your wallet app.";
      walletList.appendChild(message);
    }

    wallets.forEach(item => {
      const button = document.createElement("button");

      button.type = "button";
      button.className = "wallet-option";
      button.textContent = "◈ " + item.name;

      button.addEventListener("click", () => {
        connectWallet(item);
      });

      walletList.appendChild(button);
    });

    const isMobile = /iPhone|iPad|iPod|Android/i.test(
      navigator.userAgent
    );

    if (isMobile) {
      const phantomButton = document.createElement("button");

      phantomButton.type = "button";
      phantomButton.textContent = "◈ Open Phantom Mobile";
      phantomButton.addEventListener("click", openPhantomMobile);

      walletList.appendChild(phantomButton);
    }
  }

  // WATCH WALLET STANDARD ACCOUNT CHANGES
  function watchStandardWallet(wallet) {
    const eventsFeature = wallet.features?.["standard:events"];

    if (!eventsFeature) return;

    const handler = event => {
      if (connectedWallet !== wallet) return;

      if (event.accounts) {
        const account = event.accounts.find(account =>
          account.chains?.some(chain => chain.startsWith("solana:"))
        );

        if (account) {
          showWallet(
            wallet.name,
            account.address,
            wallet,
            account,
            null
          );
        } else {
          clearWallet("Wallet account disconnected.");
        }
      }
    };

    const unsubscribe = eventsFeature.on("change", handler);

    if (typeof unsubscribe === "function") {
      standardUnsubscribe = unsubscribe;
    }
  }

  // WATCH PHANTOM / SOLFLARE ACCOUNT CHANGES
  function watchInjectedWallet(provider, name) {
    if (typeof provider.on !== "function") return;

    const accountHandler = publicKey => {
      if (connectedProvider !== provider) return;

      if (publicKey) {
        showWallet(
          name,
          publicKey.toString(),
          null,
          null,
          provider
        );
      } else {
        clearWallet("Wallet account disconnected.");
      }
    };

    const disconnectHandler = () => {
      if (connectedProvider === provider) {
        clearWallet("Wallet disconnected.");
      }
    };

    provider.on("accountChanged", accountHandler);
    provider.on("disconnect", disconnectHandler);

    injectedListeners.push(
      { provider, event: "accountChanged", handler: accountHandler },
      { provider, event: "disconnect", handler: disconnectHandler }
    );
  }

  // CONNECT WALLET
  async function connectWallet(item) {
    if (isConnecting) return;

    isConnecting = true;

    const buttons = walletList.querySelectorAll("button");
    buttons.forEach(button => button.disabled = true);

    try {
      walletStatus.textContent = "Connecting to " + item.name + "...";

      removeWalletListeners();

      if (item.type === "standard") {
        const connectFeature =
          item.wallet.features["standard:connect"];

        const result = await connectFeature.connect();

        const account = result.accounts?.find(account =>
          account.chains?.some(chain => chain.startsWith("solana:"))
        );

        if (!account) {
          throw new Error("No Solana account was returned by the wallet.");
        }

        showWallet(
          item.name,
          account.address,
          item.wallet,
          account,
          null
        );

        watchStandardWallet(item.wallet);
      }

      else if (item.type === "injected") {
        const provider = item.provider;

        const response = await provider.connect();

        const publicKey =
          response?.publicKey || provider.publicKey;

        const address = publicKey?.toString();

        if (!address) {
          throw new Error("Could not retrieve your wallet address.");
        }

        showWallet(
          item.name,
          address,
          null,
          null,
          provider
        );

        watchInjectedWallet(provider, item.name);
      }

    } catch (error) {
      console.error("NexusWeb wallet connection error:", error);

      walletStatus.textContent =
        error?.message || "Wallet connection failed.";

    } finally {
      isConnecting = false;
      buttons.forEach(button => button.disabled = false);
    }
  }

  // OPEN WALLET PICKER
  connectButton.addEventListener("click", () => {
    refreshWallets();

    walletPicker.hidden = false;
    walletStatus.textContent = "Choose a wallet to connect.";
  });

  // COPY FULL WALLET ADDRESS
  copyWalletButton.addEventListener("click", async () => {
    let address = null;

    if (connectedAccount) {
      address = connectedAccount.address;
    } else if (connectedProvider?.publicKey) {
      address = connectedProvider.publicKey.toString();
    }

    if (!address) return;

    try {
      await navigator.clipboard.writeText(address);
      walletStatus.textContent = "Wallet address copied!";
    } catch (error) {
      console.error("Wallet copy error:", error);

      walletStatus.textContent =
        "Unable to copy. Please copy the address manually.";
    }
  });

  // DISCONNECT WALLET
  disconnectButton.addEventListener("click", async () => {
    if (isConnecting) return;

    try {
      const wallet = connectedWallet;
      const provider = connectedProvider;

      // Clear local listeners before disconnecting.
      removeWalletListeners();

      if (wallet) {
        const disconnectFeature =
          wallet.features?.["standard:disconnect"];

        if (disconnectFeature) {
          await disconnectFeature.disconnect();
        }
      }

      if (
        provider &&
        typeof provider.disconnect === "function"
      ) {
        await provider.disconnect();
      }

      clearWallet("Wallet disconnected.");

    } catch (error) {
      console.error("NexusWeb wallet disconnect error:", error);

      walletStatus.textContent =
        "Could not disconnect. Try again in your wallet.";
    }
  });

  // LOAD WALLET STANDARD
  try {
    const walletStandard = await import(
      "https://esm.sh/@wallet-standard/app"
    );

    const getWallets = walletStandard.getWallets;
    registry = getWallets();

    registry.on("register", () => {
      refreshWallets();
    });

    registry.on("unregister", (...wallets) => {
      if (wallets.includes(connectedWallet)) {
        clearWallet("Wallet is no longer available.");
      }

      refreshWallets();
    });

  } catch (error) {
    console.warn(
      "Wallet Standard discovery unavailable. Using injected wallet support.",
      error
    );
  }

  // INITIALIZE
  clearWallet("Not connected.");
  refreshWallets();

/* =========================================
   NEXUS TRADE & BUY BUTTONS
   BOTH BUTTONS OPEN THE SAME MENU
========================================= */

document.addEventListener("DOMContentLoaded", function () {
    const buyButton = document.getElementById("buyNexusToggle");
    const tradeButton = document.getElementById("tradeToggle");
    const menu = document.getElementById("tradeMenu");

    if (!buyButton || !tradeButton || !menu) {
        console.error("Nexus dropdown: missing button or menu.");
        return;
    }

    function openMenu() {
        menu.hidden = false;

        buyButton.setAttribute("aria-expanded", "true");
        tradeButton.setAttribute("aria-expanded", "true");

        menu.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    function closeMenu() {
        menu.hidden = true;

        buyButton.setAttribute("aria-expanded", "false");
        tradeButton.setAttribute("aria-expanded", "false");
    }

    buyButton.addEventListener("click", function (event) {
        event.preventDefault();
        event.stopPropagation();
        openMenu();
    });

    tradeButton.addEventListener("click", function (event) {
        event.preventDefault();
        event.stopPropagation();

        if (menu.hidden) {
            openMenu();
        } else {
            closeMenu();
        }
    });

    menu.addEventListener("click", function (event) {
        event.stopPropagation();
    });

    document.addEventListener("click", function () {
        closeMenu();
    });

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
            closeMenu();
        }
    });

    closeMenu();
});

    }

    // Open or close the dropdown when either button is clicked.
    toggles.forEach(button => {

        button.addEventListener("click", function (event) {
            event.preventDefault();
            event.stopPropagation();

            const shouldOpen = menu.hidden;

            closeMenu();

            if (shouldOpen) {
                menu.hidden = false;

                toggles.forEach(toggle => {
                    toggle.setAttribute("aria-expanded", "true");
                });
            }
        });

    });

    // Close when clicking outside the dropdown.
    document.addEventListener("click", function (event) {

        const clickedToggle = toggles.some(button =>
            button.contains(event.target)
        );

        if (!clickedToggle && !menu.contains(event.target)) {
            closeMenu();
        }

    });

    // Close when pressing Escape.
    document.addEventListener("keydown", function (event) {

        if (event.key === "Escape") {
            closeMenu();
        }

    });

    // Start with the dropdown closed.
    closeMenu();

});