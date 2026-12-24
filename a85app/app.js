// Opens the A85 pages of the office computer inside this site. No A85 page or
// data is stored here: everything is fetched after sign-in and sent back there.
(() => {
  "use strict";
  const BASE = window.A85_BASE || "https://joeamon.com";
  const KEY = "a85_token", HOME = "/A85/alarm";
  try { void top.location.href; } catch { document.body.textContent = ""; return; }

  const realFetch = window.fetch.bind(window), realOpen = XMLHttpRequest.prototype.open;
  const realReplace = history.replaceState.bind(history);
  const $ = id => document.getElementById(id);
  const token = () => sessionStorage.getItem(KEY) || "";
  const toUrl = (value, from) => { const url = new URL(value, from); return url.origin === BASE ? url : null; };

  let page = null;
  try { page = toUrl(new URLSearchParams(location.search).get("p") || HOME, BASE); } catch { /* use home */ }
  if (!page || /^\/(A85\/)?api\//i.test(page.pathname)) page = new URL(HOME, BASE);
  // Older pages are also linked without the /A85 prefix.
  const viewUrl = url => `${location.pathname}?p=${encodeURIComponent(url.pathname + url.search)}${url.hash}`;
  const isApi = url => /^\/(A85\/)?api\//i.test(url.pathname);
  const inA85 = value => {
    try {
      const url = new URL(value, page);
      if (url.origin === BASE) return url;
      // Absolute links built from this site's own address.
      return null;
    } catch { return null; }
  };

  function signedOut() { sessionStorage.removeItem(KEY); location.reload(); }

  async function call(url, options = {}) {
    const headers = new Headers(options.headers);
    headers.set("Authorization", `Bearer ${token()}`);
    return realFetch(url.href, { ...options, headers, credentials: "omit" });
  }

  window.fetch = async (input, options) => {
    const url = typeof input === "string" || input instanceof URL ? inA85(input) : null;
    if (!url) return realFetch(input, options);
    const response = await call(url, options);
    if (response.status === 401) signedOut();
    return response;
  };

  XMLHttpRequest.prototype.open = function (method, value, ...rest) {
    const url = inA85(value);
    realOpen.call(this, method, url ? url.href : value, ...(rest.length ? rest : [true]));
    if (url) {
      this.setRequestHeader("Authorization", `Bearer ${token()}`);
      this.addEventListener("load", () => { if (this.status === 401) signedOut(); });
    }
  };

  async function download(url) {
    try {
      const response = await window.fetch(url.href);
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "ดาวน์โหลดไม่สำเร็จ");
      const name = /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(response.headers.get("Content-Disposition") || "");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = name ? decodeURIComponent(name[1]) : "A85.xlsx";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch (error) { alert(error.message); }
  }

  function go(value, newTab) {
    const url = inA85(value);
    if (!url) { if (newTab) window.open(value, "_blank", "noopener"); else location.href = value; return; }
    if (isApi(url)) return void download(url);
    if (newTab) window.open(viewUrl(url), "_blank"); else location.href = viewUrl(url);
  }

  // Names used by the rewritten page code below.
  Object.defineProperty(window, "A85_LOCATION", { set: value => go(value) });
  window.A85_SEARCH = page.search;
  window.A85_FRAME = value => { const url = inA85(value); return url ? viewUrl(url) : value; };
  history.replaceState = (state, title, value) => {
    const text = String(value ?? "");
    realReplace(state, title, text.startsWith(location.pathname) && !text.includes("?") ? location.pathname + location.search + text.slice(location.pathname.length) : value);
  };

  function onClick(event) {
    const link = event.target.closest?.("a[href]");
    if (!link || event.defaultPrevented) return;
    const href = link.getAttribute("href");
    if (/^(#|blob:|data:|javascript:|mailto:|tel:)/i.test(href) || !inA85(href)) return;
    event.preventDefault();
    go(href, link.target === "_blank" || event.ctrlKey || event.metaKey || event.shiftKey);
  }

  async function show(html) {
    // Page scripts that come from the A85 API need the token, so inline them.
    const scripts = [...html.matchAll(/<script src="(\/[^"]+)"><\/script>/g)];
    const bodies = await Promise.all(scripts.map(async match => {
      const response = await window.fetch(match[1]);
      if (!response.ok) throw new Error("โหลดข้อมูล A85 ไม่สำเร็จ");
      return (await response.text()).replace(/<\/script/gi, "<\\/script");
    }));
    html = html
      .replace(/([^\w.$]|window\.)location(?:\.href)?\s*=(?!=)/g, (_all, before) => `${before === "window." ? "" : before}A85_LOCATION=`)
      .replace(/\blocation\.search\b/g, "A85_SEARCH")
      .replace(/\.src=src\b/g, ".src=A85_FRAME(src)");
    scripts.forEach((match, i) => { html = html.replace(match[0], () => `<script>${bodies[i]}</script>`); });
    document.open();
    document.addEventListener("click", onClick);
    document.write(html);
    // The page may still be loading its styles here, before it has a body.
    if (window === window.top) {
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addLogout);
      else addLogout();
    }
    document.close();
  }

  function addLogout() {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "ออกจากระบบ";
    button.style.cssText = "all:initial;position:fixed;left:12px;bottom:12px;z-index:2147483647;padding:9px 14px;border:1px solid #8fa3b5;border-radius:999px;background:#fff;color:#9b2525;font:700 13px 'Leelawadee UI','Segoe UI',Tahoma,sans-serif;cursor:pointer;box-shadow:0 2px 8px #0003";
    button.addEventListener("click", () => { if (confirm("ออกจากระบบ A85?")) signedOut(); });
    const style = document.createElement("style");
    style.textContent = "@media print{#a85-logout{display:none!important}}#a85-logout:focus-visible{outline:3px solid #1767a3!important}";
    button.id = "a85-logout";
    document.body.append(style, button);
  }

  function showLogin(message) {
    $("loading").hidden = true;
    $("login").hidden = false;
    $("error").hidden = !message;
    $("error").textContent = message || "";
    $("password").focus();
  }

  async function start() {
    if (!token()) return showLogin();
    try {
      const response = await call(page);
      if (response.status === 401) { sessionStorage.removeItem(KEY); return showLogin("กรุณาเข้าสู่ระบบใหม่"); }
      if (!response.ok || !/text\/html/i.test(response.headers.get("Content-Type") || "")) throw new Error(response.status === 502 ? "A85 ยังไม่เปิดบนเครื่อง" : "เปิดหน้านี้ไม่ได้");
      await show(await response.text());
    } catch (error) {
      $("loading").textContent = error instanceof TypeError ? "ติดต่อเครื่อง A85 ไม่ได้ ตรวจว่าคอมเปิดอยู่ แล้วโหลดหน้านี้ใหม่" : error.message;
    }
  }

  $("form").addEventListener("submit", async event => {
    event.preventDefault();
    $("submit").disabled = true;
    try {
      const response = await realFetch(`${BASE}/A85/token`, { method: "POST", credentials: "omit", body: new URLSearchParams({ password: $("password").value }) });
      const result = await response.json();
      if (!response.ok) return showLogin(result.error);
      sessionStorage.setItem(KEY, result.token);
      $("password").value = "";
      $("login").hidden = true;
      $("loading").hidden = false;
      await start();
    } catch { showLogin("ติดต่อ joeamon.com ไม่ได้ (ไม่เกี่ยวกับรหัส) ตรวจว่าคอม A85 เปิดอยู่ และเน็ตของเครื่องนี้เปิด joeamon.com ได้"); }
    finally { const button = $("submit"); if (button) button.disabled = false; }
  });
  start();
})();
