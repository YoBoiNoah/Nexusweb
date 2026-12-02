
document.addEventListener("DOMContentLoaded", function () {
  // Find wallet HTML elements
  const connectButton = document.getElementById("connectWallet");
  const walletInfo = document.getElementById("walletInfo");
  const walletAddress = document.getElementById("walletAddress");
  const copyButton = document.getElementById("copyWallet");
  const disconnectButton = document.getElementById("disconnectWallet");
  const walletStatus = document.getElementById("walletStatus");

  if (
    !connectButton ||
    !walletInfo ||
    !walletAddress ||
    !copyButton ||
    !disconnectButton ||
    !walletStatus
  ) {
    console.error("Wallet HTML elements could not be found.");
    return;
  }

  let connectedProvider = null;

  // Detect Phantom first, then Solflare
  function getWalletProvider() {
    const phantom = window.phantom?.solana;

    if (phantom?.isPhantom) {
      return phantom;
    }

    // Compatibility fallback for Phantom
    if (window.solana?.isPhantom) {
      return window.solana;
    }

    const solflare = window.solflare;

    if (solflare?.isSolflare) {
      return solflare;
    }

    return null;
  }

  function showStatus(message, isError = false) {
    walletStatus.textContent = message;
    walletStatus.style.color = isError ? "#ff7777" : "#55d88a";
  }

  function showWallet(address) {
    walletAddress.textContent =
      address.slice(0, 4) + "..." + address.slice(-4);

    connectButton.hidden = true;
    walletInfo.hidden = false;

    showStatus("Wallet connected successfully.");
  }

  function hideWallet(message = "Wallet disconnected.") {
    connectedProvider = null;
    walletInfo.hidden = true;
    connectButton.hidden = false;
    walletAddress.textContent = "";

    showStatus(message);
  }

  // Connect wallet
  connectButton.addEventListener("click", async function () {
    const provider = getWalletProvider();

    if (!provider) {
      showStatus(
        "Phantom was not detected. Open this website inside Phantom's browser.",
        true
      );

      return;
    }

    try {
      showStatus("Connecting to Phantom...");

      const response = await provider.connect();

      connectedProvider = provider;

      const publicKey = response?.publicKey || provider.publicKey;

      if (!publicKey) {
        throw new Error("Wallet did not return a public address.");
      }

      showWallet(publicKey.toString());

    } catch (error) {
      console.error("Wallet connection failed:", error);
      showStatus("Wallet connection was unsuccessful.", true);
    }
  });

  // Copy wallet address
  copyButton.addEventListener("click", async function () {
    if (!connectedProvider?.publicKey) {
      showStatus("No wallet is connected.", true);
      return;
    }

    const address = connectedProvider.publicKey.toString();

    try {
      await navigator.clipboard.writeText(address);

      copyButton.textContent = "✓";
      showStatus("Wallet address copied.");

      setTimeout(function () {
        copyButton.textContent = "⧉";
      }, 1500);

    } catch (error) {
      console.error("Copy failed:", error);
      showStatus("Copy failed. Please copy the address manually.", true);
    }
  });

  // Disconnect wallet
  disconnectButton.addEventListener("click", async function () {
    try {
      if (connectedProvider) {
        await connectedProvider.disconnect();
      }
    } catch (error) {
      console.error("Wallet disconnect error:", error);
    }

    hideWallet();
  });

  // Detect account changes
  function handleAccountChange(publicKey) {
    if (publicKey) {
      showWallet(publicKey.toString());
    } else {
      hideWallet("Wallet account disconnected.");
    }
  }

  // Listen for wallet events
  function registerWalletEvents(provider) {
    if (!provider || typeof provider.on !== "function") {
      return;
    }

    provider.on("accountChanged", handleAccountChange);

    provider.on("disconnect", function () {
      hideWallet("Wallet disconnected.");
    });
  }

  // Register events for available wallets
  const phantom = window.phantom?.solana || window.solana;
  const solflare = window.solflare;

  if (phantom?.isPhantom) {
    registerWalletEvents(phantom);
  }

  if (solflare?.isSolflare) {
    registerWalletEvents(solflare);
  }

  console.log("Nexusweb wallet script loaded successfully.");
});
