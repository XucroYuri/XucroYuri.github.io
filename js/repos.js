/* Load public, original GitHub repos for XucroYuri. No tokens. */
(function () {
  var OWNER = "XucroYuri";
  var API = "https://api.github.com/users/" + OWNER + "/repos?per_page=100&type=owner&sort=pushed&page=";
  var CACHE_KEY = "xy-oss-repos-v5";
  var script = document.currentScript;
  var excludeUrl = (script && script.getAttribute("data-exclude")) || "js/repos-exclude.json";
  var lang = (document.documentElement.lang || "zh").toLowerCase();
  var isEn = lang.indexOf("en") === 0;
  var copy = isEn
    ? {
        loading: "Loading repositories from GitHub…",
        fail: "GitHub is temporarily unavailable. The list could not be loaded.",
        failCache: "GitHub is temporarily unavailable. Showing the last successful list.",
        empty: "No public repositories to show.",
        sortLabel: "Sort repositories",
        sortPushed: "Last push",
        sortStars: "Stars",
      }
    : {
        loading: "正在从 GitHub 读取仓库…",
        fail: "暂时无法从 GitHub 读取。",
        failCache: "暂时无法从 GitHub 读取，正在显示上次成功结果。",
        empty: "暂无可以展示的公开仓库。",
        sortLabel: "排序",
        sortPushed: "最近推送",
        sortStars: "星标",
      };

  var statusEl = document.getElementById("oss-status");
  var listEl = document.getElementById("oss-list");
  if (!listEl) return;
  var currentItems = [];
  var sortMode = "pushed";

  function setStatus(text, visible) {
    if (!statusEl) return;
    if (!visible || !text) {
      statusEl.hidden = true;
      statusEl.textContent = "";
      return;
    }
    statusEl.hidden = false;
    statusEl.textContent = text;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeHttpUrl(u) {
    if (!u) return null;
    try {
      var url = new URL(u);
      if (url.protocol !== "https:" && url.protocol !== "http:") return null;
      return url.href;
    } catch (e) {
      return null;
    }
  }

  function externalHomepage(u) {
    var href = safeHttpUrl(u);
    if (!href) return null;
    try {
      var host = new URL(href).hostname.replace(/^www\./, "");
      if (host === "github.com" || host === "gist.github.com") return null;
      return { href: href, label: host };
    } catch (e) {
      return null;
    }
  }

  function readCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !Array.isArray(data.items)) return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function writeCache(items) {
    try {
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ fetchedAt: Date.now(), items: items })
      );
    } catch (e) {}
  }

  function normalize(repo) {
    return {
      id: repo.id,
      name: repo.name,
      html_url: repo.html_url,
      homepage: repo.homepage || "",
      pushed_at: repo.pushed_at || "",
      stargazers_count: typeof repo.stargazers_count === "number" ? repo.stargazers_count : 0,
      description: typeof repo.description === "string" ? repo.description.replace(/\s+/g, " ").trim() : "",
    };
  }

  function hasRecognizedLicense(repo) {
    var lic = repo.license;
    if (!lic || typeof lic !== "object") return false;
    return !!(lic.key || lic.spdx_id);
  }

  function hasNonEmptyDescription(repo) {
    var d = repo && repo.description;
    if (typeof d !== "string") return false;
    return d.replace(/\s+/g, " ").trim().length > 0;
  }

  function isExcludedName(name, excludeSet) {
    var n = String(name || "");
    if (excludeSet[n.toLowerCase()]) return true;
    if (/\.github\.io$/i.test(n)) return true;
    return false;
  }

  function selectRepos(repos, excludeSet) {
    var seen = {};
    var out = [];
    for (var i = 0; i < repos.length; i++) {
      var r = repos[i];
      if (!r || r.fork) continue;
      if (r.archived) continue;
      var owner = r.owner && r.owner.login;
      if (owner && owner !== OWNER) continue;
      if (isExcludedName(r.name, excludeSet)) continue;
      if (!hasRecognizedLicense(r)) continue;
      if (!hasNonEmptyDescription(r)) continue;
      if (!r.name || !r.html_url) continue;
      if (seen[r.id]) continue;
      seen[r.id] = true;
      out.push(normalize(r));
    }
    return out;
  }

  function applyExcludeToCached(items, excludeSet) {
    return (items || []).filter(function (r) {
      return r && r.name && !isExcludedName(r.name, excludeSet) && hasNonEmptyDescription(r);
    });
  }

  function sortItems(items, mode) {
    var out = (items || []).slice();
    out.sort(function (a, b) {
      if (mode === "stars") {
        var sa = a.stargazers_count || 0;
        var sb = b.stargazers_count || 0;
        if (sa !== sb) return sb - sa;
      }
      var pa = a.pushed_at || "";
      var pb = b.pushed_at || "";
      if (pa !== pb) return pa < pb ? 1 : -1;
      return String(a.name || "").localeCompare(String(b.name || ""));
    });
    return out;
  }

  function show(items) {
    currentItems = items || [];
    render(sortItems(currentItems, sortMode));
  }

  function bindSortControls() {
    var wrap = document.getElementById("oss-sort");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.id = "oss-sort";
      listEl.parentNode.insertBefore(wrap, listEl);
    }
    wrap.className = "oss-sort";
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", copy.sortLabel);
    wrap.innerHTML =
      '<button type="button" data-sort="pushed" aria-pressed="true">' +
      copy.sortPushed +
      '</button><button type="button" data-sort="stars" aria-pressed="false">' +
      copy.sortStars +
      "</button>";
    wrap.addEventListener("click", function (ev) {
      var btn = ev.target.closest("button[data-sort]");
      if (!btn) return;
      var next = btn.getAttribute("data-sort") === "stars" ? "stars" : "pushed";
      if (next === sortMode) return;
      sortMode = next;
      var buttons = wrap.querySelectorAll("button[data-sort]");
      for (var i = 0; i < buttons.length; i++) {
        buttons[i].setAttribute("aria-pressed", buttons[i].getAttribute("data-sort") === sortMode ? "true" : "false");
      }
      render(sortItems(currentItems, sortMode));
    });
  }

  function render(items) {
    listEl.innerHTML = "";
    if (!items || !items.length) {
      setStatus(copy.empty, true);
      return;
    }
    var html = [];
    for (var i = 0; i < items.length; i++) {
      var r = items[i];
      var href = safeHttpUrl(r.html_url);
      if (!href) continue;
      var home = externalHomepage(r.homepage);
      var desc = (r.description || "").trim();
      var line =
        '<li><div class="oss-head"><a class="oss-name" href="' +
        escapeHtml(href) +
        '" rel="noopener noreferrer" target="_blank">' +
        escapeHtml(r.name) +
        "</a>";
      if (home) {
        line +=
          ' <a class="oss-home" href="' +
          escapeHtml(home.href) +
          '" rel="noopener noreferrer" target="_blank">' +
          escapeHtml(home.label) +
          "</a>";
      }
      line += "</div>";
      if (desc) {
        line +=
          '<p class="oss-desc" title="' +
          escapeHtml(desc) +
          '">' +
          escapeHtml(desc) +
          "</p>";
      }
      line += "</li>";
      html.push(line);
    }
    listEl.innerHTML = html.join("");
    listEl.classList.add("is-ready");
  }

  async function fetchExcludeSet() {
    var res = await fetch(excludeUrl, { cache: "no-cache" });
    if (!res.ok) throw new Error("exclude " + res.status);
    var data = await res.json();
    var set = {};
    var list = (data && data.exclude) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i]) set[String(list[i]).toLowerCase()] = true;
    }
    return set;
  }

  async function fetchAllRepos() {
    var items = [];
    for (var page = 1; page <= 10; page++) {
      var res = await fetch(API + page, {
        headers: { Accept: "application/vnd.github+json" },
      });
      if (!res.ok) throw new Error("github " + res.status);
      var batch = await res.json();
      if (!Array.isArray(batch) || batch.length === 0) break;
      items = items.concat(batch);
      if (batch.length < 100) break;
    }
    return items;
  }

  async function init() {
    setStatus(copy.loading, true);
    var excludeSet = null;
    try {
      excludeSet = await fetchExcludeSet();
    } catch (e) {
      excludeSet = null;
    }

    var cache = readCache();

    try {
      if (!excludeSet) throw new Error("no exclude list");
      var raw = await fetchAllRepos();
      var items = selectRepos(raw, excludeSet);
      writeCache(items);
      setStatus("", false);
      show(items);
    } catch (e) {
      var fallback = cache ? cache.items : null;
      if (fallback && excludeSet) fallback = applyExcludeToCached(fallback, excludeSet);
      if (fallback && fallback.length) {
        setStatus(copy.failCache, true);
        show(fallback);
        if (statusEl) statusEl.hidden = false;
      } else {
        listEl.innerHTML = "";
        setStatus(copy.fail, true);
      }
    }
  }

  bindSortControls();
  init();
})();
