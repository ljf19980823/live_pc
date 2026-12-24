(() => {
  const androidVersionUrl = "/portal/api/edu/sso/latestVersion?osName=Android";
  const androidButtons = document.querySelectorAll('[data-platform="android"]');
  const status = document.querySelector(".download-status");
  let androidPending = false;

  function detectPlatform() {
    const { userAgent, userAgentData, platform, maxTouchPoints } = navigator;
    const reportedPlatform = userAgentData?.platform || platform;
    const isDesktopModeIPad = /Mac/i.test(reportedPlatform) && maxTouchPoints > 1;

    if (/Android/i.test(reportedPlatform) || /Android/i.test(userAgent)) return "android";
    if (/iPhone|iPad|iPod/i.test(reportedPlatform) || /iPhone|iPad|iPod/i.test(userAgent) || isDesktopModeIPad) {
      return "ios";
    }
    if (/Windows|Win32|Win64/i.test(reportedPlatform) || /Windows/i.test(userAgent)) return "windows";
    if (/Mac/i.test(reportedPlatform) || /Macintosh/i.test(userAgent)) return "mac";
    return null;
  }

  const currentPlatform = detectPlatform();
  document.querySelectorAll("[data-platform]").forEach((button) => {
    const platform = button.dataset.platform;
    const descriptions = [];
    if (platform === "android") descriptions.push("android-platform");
    if (platform === currentPlatform) {
      button.classList.add("is-recommended");
      descriptions.push("current-platform");
    }
    if (descriptions.length) button.setAttribute("aria-describedby", descriptions.join(" "));
  });

  async function downloadAndroid() {
    if (androidPending) return;
    androidPending = true;
    status.textContent = "正在获取安卓下载地址…";
    androidButtons.forEach((button) => button.setAttribute("aria-disabled", "true"));

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(androidVersionUrl, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("Version request failed");

      const version = await response.json();
      const address = version?.data?.mobileDownloadUrl;
      if (typeof address !== "string" || !address.trim()) {
        throw new Error("Missing Android download URL");
      }
      const downloadUrl = new URL(address, window.location.origin);
      if (downloadUrl.protocol !== "https:") throw new Error("Invalid Android download URL");

      window.location.assign(downloadUrl.href);
      status.textContent = "";
    } catch {
      status.textContent = "暂时无法获取安卓下载地址，请点击重试。";
    } finally {
      window.clearTimeout(timeout);
      androidPending = false;
      androidButtons.forEach((button) => button.removeAttribute("aria-disabled"));
    }
  }

  androidButtons.forEach((button) => button.addEventListener("click", downloadAndroid));
})();
