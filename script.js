
/* =========================================
   NEXUSWEB - SOLANA WALLET CONNECTION
   Wallet Standard + Phantom + Solflare
   Supabase Session & Event Tracking
========================================= */

document.addEventListener("DOMContentLoaded", async () => {

  // =========================================
  // SUPABASE INITIALIZATION
  // =========================================

  let supabaseClient = null;

  const SUPABASE_URL =
    "https://vwxsgyazfydcqehttfbo.supabase.co";

  const SUPABASE_KEY =
    "sb_publishable_37K77XLpuoUU3FmF9YgoSA_m5BYJjZp";

  try {
    const { createClient } = await import(
      "https://esm.sh/@supabase/supabase-js@2"
    );

    supabaseClient = createClient(
      SUPABASE_URL,
      SUPABASE_KEY
    );

    console.log("NexusWeb: Supabase initialized.");

  } catch (error) {
    console.error(
      "NexusWeb: Supabase initialization failed:",
      error
    );
  }

  // =========================================
  // HTML ELEMENTS
  // =========================================

  const connectButton =
    document.getElementById("connectWalletBtn");

  const disconnectButton =
    document.getElementById("disconnectWalletBtn");

  const walletPicker =
    document.getElementById("walletPicker");

  const walletList =
    document.getElementById("walletList");

  const walletStatus =
    document.getElementById("walletStatus");

  const walletInfo =
    document.getElementById("walletInfo");

  const walletAddress =
    document.getElementById("walletAddress");

  const copyWalletButton =
    document.getElementById("copyWallet");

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
    console.error(
      "NexusWeb: Wallet HTML elements are missing."
    );
    return;
  }

  // =========================================
  // WALLET STATE
  // =========================================

  let registry = null;

  let connectedWallet = null;
  let connectedAccount = null;
  let connectedProvider = null;

  let isConnecting = false;

  let standardUnsubscribe = null;
  let injectedListeners = [];

  let activeSessionMeta = null;

  // =========================================
  // SUPABASE EVENT TRACKING
  // =========================================

  async function recordWalletEvent(eventType, walletData) {

    if (!supabaseClient || !walletData?.address) {
      return;
    }

    const { error } = await supabaseClient
      .from("nexus_wallet_events")
      .insert({
        "wallet id": walletData.address,
        "event type": eventType,
        "wallet name": walletData.name,
        "wallet type": walletData.type
      });

    if (error) {
      console.error(
        "NexusWeb: Wallet event insert failed:",
        error
      );
    } else {
      console.log(
        "NexusWeb: Wallet event recorded:",
        eventType
      );
    }
  }

  // =========================================
  // START WALLET SESSION
  // =========================================

  async function startWalletSession(name, address, type) {

    if (!address) return;

    const now = new Date().toISOString();

    const walletData = {
      name: name,
      address: address,
      type: type,
      connectedAt: now
    };

    activeSessionMeta = walletData;

    if (!supabaseClient) {
      console.error(
        "NexusWeb: Supabase is unavailable."
      );
      return;
    }

    const { error } = await supabaseClient
      .from("nexus_wallet_sessions")
      .insert({
        "wallet id": address,
        "wallet name": name,
        "wallet type": type,
        "connected at": now,
        "last seen at": now
      });

    if (error) {
      console.error(
        "NexusWeb: Wallet session insert failed:",
        error
      );
    } else {
      console.log(
        "NexusWeb: Wallet session created."
      );
    }

    await recordWalletEvent("connected", walletData);
  }

  // =========================================
  // FINISH WALLET SESSION
  // =========================================

  async function finishWalletSession(
    eventType = "disconnected"
  ) {

    const walletData = activeSessionMeta;

    if (!walletData) return;

    // Clear local session immediately to prevent duplicates.
    activeSessionMeta = null;

    if (supabaseClient) {

      const now = new Date().toISOString();

      const { error } = await supabaseClient
        .from("nexus_wallet_sessions")
        .update({
          "last seen at": now,
          "disconnected at": now
        })
        .eq("wallet id", walletData.address)
        .eq("connected at", walletData.connectedAt)
        .is("disconnected at", null);

      if (error) {
        console.error(
          "NexusWeb: Wallet session update failed:",
          error
        );
      } else {
        console.log(
          "NexusWeb: Wallet session updated."
        );
      }
    }

    await recordWalletEvent(eventType, walletData);
  }

  // =========================================
  // ACCOUNT CHANGE HANDLING
  // =========================================

  async function handleWalletAccountChange(
    name,
    address,
    type,
    wallet,
    account,
    provider
  ) {

    if (!address) return;

    const previousAddress =
      activeSessionMeta?.address;

    if (
      previousAddress &&
      previousAddress !== address
    ) {

      await finishWalletSession("account_changed");

      showWallet(
        name,
        address,
        wallet,
        account,
        provider
      );

      await startWalletSession(
        name,
        address,
        type
      );

      return;
    }

    showWallet(
      name,
      address,
      wallet,
      account,
      provider
    );

    if (!activeSessionMeta) {
      await startWalletSession(
        name,
        address,
        type
      );
    }
  }

  // =========================================
  // ADDRESS DISPLAY
  // =========================================

  function shortenAddress(address) {
    return (
      address.slice(0, 6) +
      "..." +
      address.slice(-6)
    );
  }

  // =========================================
  // REMOVE WALLET LISTENERS
  // =========================================

  function removeWalletListeners() {

    if (typeof standardUnsubscribe === "function") {
      standardUnsubscribe();
      standardUnsubscribe = null;
    }

    injectedListeners.forEach(
      ({ provider, event, handler }) => {

        if (
          typeof provider.removeListener === "function"
        ) {
          provider.removeListener(event, handler);

        } else if (
          typeof provider.off === "function"
        ) {
          provider.off(event, handler);
        }
      }
    );

    injectedListeners = [];
  }

  // =========================================
  // SHOW CONNECTED WALLET
  // =========================================

  function showWallet(
    name,
    address,
    wallet = null,
    account = null,
    provider = null
  ) {

    connectedWallet = wallet;
    connectedAccount = account;
    connectedProvider = provider;

    walletAddress.textContent =
      shortenAddress(address);

    walletInfo.hidden = false;
    walletPicker.hidden = true;

    connectButton.hidden = true;
    disconnectButton.hidden = false;

    walletStatus.textContent =
      name + " connected successfully!";
  }

  // =========================================
  // CLEAR WALLET
  // =========================================

  async function clearWallet(
    message = "Wallet disconnected."
  ) {

    removeWalletListeners();

    await finishWalletSession("disconnected");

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

  // =========================================
  // CHECK WALLET STANDARD SUPPORT
  // =========================================

  function isSolanaWallet(wallet) {

    return (
      wallet.chains?.some(
        chain => chain.startsWith("solana:")
      ) &&
      wallet.features?.["standard:connect"]
    );
  }

  // =========================================
  // FIND INJECTED WALLETS
  // =========================================

  function getInjectedWallets() {

    const wallets = [];

    const phantom =
      window.phantom?.solana ||
      (window.solana?.isPhantom
        ? window.solana
        : null);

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

  // =========================================
  // GET AVAILABLE WALLETS
  // =========================================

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
        entry =>
          entry.name.toLowerCase() ===
          item.name.toLowerCase()
      );

      if (!alreadyListed) {
        results.push(item);
      }
    });

    return results;
  }

  // =========================================
  // PHANTOM MOBILE DEEP LINK
  // =========================================

  function openPhantomMobile() {

    const siteUrl = window.location.href;
    const siteOrigin = window.location.origin;

    const phantomLink =
      "https://phantom.app/ul/browse/" +
      encodeURIComponent(siteUrl) +
      "?ref=" +
      encodeURIComponent(siteOrigin);

    walletStatus.textContent = "Opening Phantom...";

    window.location.href = phantomLink;
  }

  // =========================================
  // BUILD WALLET PICKER
  // =========================================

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

    const isMobile =
      /iPhone|iPad|iPod|Android/i.test(
        navigator.userAgent
      );

    if (isMobile) {

      const phantomButton =
        document.createElement("button");

      phantomButton.type = "button";
      phantomButton.textContent =
        "◈ Open Phantom Mobile";

      phantomButton.addEventListener(
        "click",
        openPhantomMobile
      );

      walletList.appendChild(phantomButton);
    }
  }

  // =========================================
  // WATCH WALLET STANDARD CHANGES
  // =========================================

  function watchStandardWallet(wallet) {

    const eventsFeature =
      wallet.features?.["standard:events"];

    if (!eventsFeature) return;

    const handler = event => {

      if (connectedWallet !== wallet) return;

      if (event.accounts) {

        const account = event.accounts.find(
          account =>
            account.chains?.some(
              chain => chain.startsWith("solana:")
            )
        );

        if (account) {

          handleWalletAccountChange(
            wallet.name,
            account.address,
            "standard",
            wallet,
            account,
            null
          );

        } else {

          clearWallet(
            "Wallet account disconnected."
          );
        }
      }
    };

    const unsubscribe =
      eventsFeature.on("change", handler);

    if (typeof unsubscribe === "function") {
      standardUnsubscribe = unsubscribe;
    }
  }

  // =========================================
  // WATCH PHANTOM / SOLFLARE CHANGES
  // =========================================

  function watchInjectedWallet(provider, name) {

    if (typeof provider.on !== "function") return;

    const accountHandler = publicKey => {

      if (connectedProvider !== provider) return;

      if (publicKey) {

        handleWalletAccountChange(
          name,
          publicKey.toString(),
          "injected",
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
      {
        provider,
        event: "accountChanged",
        handler: accountHandler
      },
      {
        provider,
        event: "disconnect",
        handler: disconnectHandler
      }
    );
  }

  // =========================================
  // CONNECT WALLET
  // =========================================

  async function connectWallet(item) {

    if (isConnecting) return;

    isConnecting = true;

    const buttons =
      walletList.querySelectorAll("button");

    buttons.forEach(button => {
      button.disabled = true;
    });

    try {

      walletStatus.textContent =
        "Connecting to " + item.name + "...";

      removeWalletListeners();

      if (item.type === "standard") {

        const connectFeature =
          item.wallet.features["standard:connect"];

        const result =
          await connectFeature.connect();

        const account = result.accounts?.find(
          account =>
            account.chains?.some(
              chain => chain.startsWith("solana:")
            )
        );

        if (!account) {
          throw new Error(
            "No Solana account was returned by the wallet."
          );
        }

        showWallet(
          item.name,
          account.address,
          item.wallet,
          account,
          null
        );

        watchStandardWallet(item.wallet);

        await startWalletSession(
          item.name,
          account.address,
          "standard"
        );

      } else if (item.type === "injected") {

        const provider = item.provider;

        const response = await provider.connect();

        const publicKey =
          response?.publicKey || provider.publicKey;

        const address = publicKey?.toString();

        if (!address) {
          throw new Error(
            "Could not retrieve your wallet address."
          );
        }

        showWallet(
          item.name,
          address,
          null,
          null,
          provider
        );

        watchInjectedWallet(
          provider,
          item.name
        );

        await startWalletSession(
          item.name,
          address,
          "injected"
        );
      }

    } catch (error) {

      console.error(
        "NexusWeb wallet connection error:",
        error
      );

      walletStatus.textContent =
        error?.message ||
        "Wallet connection failed.";

    } finally {

      isConnecting = false;

      buttons.forEach(button => {
        button.disabled = false;
      });
    }
  }

  // =========================================
  // OPEN WALLET PICKER
  // =========================================

  connectButton.addEventListener("click", () => {

    refreshWallets();

    walletPicker.hidden = false;

    walletStatus.textContent =
      "Choose a wallet to connect.";
  });

  // =========================================
  // COPY WALLET ADDRESS
  // =========================================

  copyWalletButton.addEventListener(
    "click",
    async () => {

      let address = null;

      if (connectedAccount) {
        address = connectedAccount.address;

      } else if (connectedProvider?.publicKey) {
        address =
          connectedProvider.publicKey.toString();
      }

      if (!address) return;

      try {

        await navigator.clipboard.writeText(address);

        walletStatus.textContent =
          "Wallet address copied!";

      } catch (error) {

        console.error(
          "Wallet copy error:",
          error
        );

        walletStatus.textContent =
          "Unable to copy. Please copy the address manually.";
      }
    }
  );

  // =========================================
  // DISCONNECT WALLET
  // =========================================

  disconnectButton.addEventListener(
    "click",
    async () => {

      if (isConnecting) return;

      disconnectButton.disabled = true;

      try {

        const wallet = connectedWallet;
        const provider = connectedProvider;

        removeWalletListeners();

        // Finish Supabase tracking before disconnecting.
        await finishWalletSession("disconnected");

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

        await clearWallet("Wallet disconnected.");

      } catch (error) {

        console.error(
          "NexusWeb wallet disconnect error:",
          error
        );

        walletStatus.textContent =
          "Could not disconnect. Try again in your wallet.";

      } finally {

        disconnectButton.disabled = false;
      }
    }
  );

  // =========================================
  // LOAD WALLET STANDARD
  // =========================================

  try {

    const walletStandard = await import(
      "https://esm.sh/@wallet-standard/app"
    );

    const getWallets =
      walletStandard.getWallets;

    registry = getWallets();

    registry.on("register", () => {
      refreshWallets();
    });

    registry.on("unregister", (...wallets) => {

      if (wallets.includes(connectedWallet)) {

        clearWallet(
          "Wallet is no longer available."
        );
      }

      refreshWallets();
    });

  } catch (error) {

    console.warn(
      "Wallet Standard discovery unavailable. Using injected wallet support.",
      error
    );
  }

  // =========================================
  // INITIALIZE
  // =========================================

  await clearWallet("Not connected.");

  refreshWallets();

});

// =========================================
// NEXUS TRADE MENU
// =========================================

document.addEventListener(
  "DOMContentLoaded",
  function () {

    const toggle =
      document.getElementById("tradeToggle");

    const menu =
      document.getElementById("tradeMenu");

    if (!toggle || !menu) return;

    toggle.addEventListener("click", function () {

      const isOpen = !menu.hidden;

      menu.hidden = isOpen;

      toggle.setAttribute(
        "aria-expanded",
        String(!isOpen)
      );
    });

    // Close menu when clicking outside.
    document.addEventListener(
      "click",
      function (event) {

        if (!event.target.closest(".trade-dropdown")) {

          menu.hidden = true;

          toggle.setAttribute(
            "aria-expanded",
            "false"
          );
        }
      }
    );

    // Close menu with Escape.
    document.addEventListener(
      "keydown",
      function (event) {

        if (event.key === "Escape") {

          menu.hidden = true;

          toggle.setAttribute(
            "aria-expanded",
            "false"
          );
        }
      }
    );

  }
);
