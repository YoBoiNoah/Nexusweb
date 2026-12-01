/* =================================
   NEXUSWEB WALLET CONNECTION
================================= */

document.addEventListener("DOMContentLoaded", function () {

  const connectButton = document.getElementById("connectWallet");
  const walletInfo = document.getElementById("walletInfo");
  const walletAddress = document.getElementById("walletAddress");
  const copyWalletButton = document.getElementById("copyWallet");
  const disconnectButton = document.getElementById("disconnectWallet");
  const walletStatus = document.getElementById("walletStatus");

  if (
    !connectButton ||
    !walletInfo ||
    !walletAddress ||
    !copyWalletButton ||
    !disconnectButton ||
    !walletStatus
  ) return;

  let provider = null;
  let connectedAddress = null;

  function showWallet(address) {
    connectedAddress = address;
    walletAddress.textContent =
      address.slice(0, 6) + "..." + address.slice(-6);

    walletInfo.hidden = false;
    connectButton.textContent = "✓ WALLET CONNECTED";
    walletStatus.textContent = "Wallet connected successfully!";
  }

  function clearWallet(message) {
    connectedAddress = null;
    provider = null;

    walletInfo.hidden = true;
    walletAddress.textContent = "";
    connectButton.textContent = "◈ CONNECT WALLET";
    walletStatus.textContent = message || "Wallet disconnected.";
  }

  connectButton.addEventListener("click", async function () {

    try {
      if (window.phantom?.solana?.isPhantom) {
        provider = window.phantom.solana;
      } else if (window.solflare?.isSolflare) {
        provider = window.solflare;
     
      } else {
        const isMobile =
          /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

        if (isMobile) {
          walletStatus.textContent = "Opening Phantom wallet...";

          const siteUrl = window.location.href;
          const siteOrigin = window.location.origin;

          const phantomLink =
            "https://phantom.com/ul/browse/" +
            encodeURIComponent(siteUrl) +
            "?ref=" + encodeURIComponent(siteOrigin);

          window.location.href = phantomLink;
          return;
        }

        walletStatus.textContent =
          "Please install Phantom or Solflare wallet.";
        return;
      }


      const response = await provider.connect();

      const address =
        response.publicKey?.toString() ||
        provider.publicKey?.toString();

      if (!address) {
        throw new Error("Could not retrieve wallet address.");
      }

      showWallet(address);

    } catch (error) {
      walletStatus.textContent =
        error.message || "Wallet connection was cancelled.";
    }

  });

  copyWalletButton.addEventListener("click", async function () {

    if (!connectedAddress) return;

    try {
      await navigator.clipboard.writeText(connectedAddress);
      walletStatus.textContent = "Wallet address copied!";
    } catch (error) {
      walletStatus.textContent =
        "Unable to copy. Please copy your address manually.";
    }

  });

  disconnectButton.addEventListener("click", async function () {

    try {
      if (provider && typeof provider.disconnect === "function") {
        await provider.disconnect();
      }
    } catch (error) {
      // Clear the local display even if the wallet disconnect fails.
    }

    clearWallet("Wallet disconnected.");

  });

  function watchProvider(walletProvider) {

    if (!walletProvider || typeof walletProvider.on !== "function") {
      return;
    }

    walletProvider.on("accountChanged", function (publicKey) {

      if (publicKey) {
        showWallet(publicKey.toString());
      } else {
        clearWallet("Wallet account disconnected.");
      }

    });

    walletProvider.on("disconnect", function () {
      clearWallet("Wallet disconnected.");
    });

  }

  if (window.phantom?.solana?.isPhantom) {
    watchProvider(window.phantom.solana);
  }

  if (window.solflare?.isSolflare) {
    watchProvider(window.solflare);
  }

});
