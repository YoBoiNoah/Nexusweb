
document.addEventListener("DOMContentLoaded", function () {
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
    !disconnectButton
  ) {
    console.error("Wallet HTML elements could not be found.");
    return;
  }

  let connectedProvider = null;

  function getWalletProvider() {
    // Prefer Phantom when both wallets are installed.
    const phantom = window.phantom?.solana;

    if (phantom?.isPhantom) {
      return phantom;
    }

    const solflare = window.solflare;

    if (solflare?.isSolflare) {
      return solflare;
    }

    return null;
  }

  function showStatus(message, isError = false) {
    if (!walletStatus) return;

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

  connectButton.addEventListener("click", async function () {
    const provider = getWalletProvider();

    if (!provider) {
      showStatus("Install Phantom or Solflare to connect.", true);

      alert(
        "No supported wallet was detected. Please install Phantom or Solflare, then refresh this page."
      );

      window.open("https://phantom.com/download", "_blank", "noopener");
      return;
    }

    try {
      showStatus("Connecting to wallet...");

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

  copyButton.addEventListener("click", async function () {
    if (!connectedProvider?.publicKey) return;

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
      showStatus("Could not copy address. Please copy it manually.", true);
    }
  });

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

  function handleAccountChange(publicKey) {
    if (publicKey) {
      showWallet(publicKey.toString());
    } else {
      hideWallet("Wallet account disconnected.");
    }
  }

  // Listen for wallet account changes.
  function listenForWalletChanges(provider) {
    if (provider && typeof provider.on === "function") {
      provider.on("accountChanged", handleAccountChange);
    }
  }

  // Listen for wallet disconnection.
  function listenForDisconnect(provider) {
    if (provider && typeof provider.on === "function") {
      provider.on("disconnect", function () {
        hideWallet("Wallet disconnected.");
      });
    }
  }

  // Register listeners for installed wallets.
  const phantom = window.phantom?.solana;
  const solflare = window.solflare;

  [phantom, solflare].forEach(function (provider) {
    if (provider) {
      listenForWalletChanges(provider);
      listenForDisconnect(provider);
    }
  });
});
