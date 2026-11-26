import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, BarChart3, Compass, Folder, Globe2, Link2, LockKeyhole,
  Plus, RefreshCw, Search, ShieldCheck, Trash2, X, Check, Copy, Pencil, Clock3
} from "lucide-react";
import { api } from "../api.js";
import LinkCard from "./LinkCard.jsx";

const PAGE_SIZE = 10;
const NAV = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "my", label: "My Links", icon: Link2 },
  { id: "explore", label: "Explore Public", icon: Compass },
  { id: "collections", label: "Collections", icon: Folder },
  { id: "analytics", label: "Analytics", icon: BarChart3 }
];

function SmashAnimation({ originalUrl, resultCode, onClose }) {
  const [copied, setCopied] = useState(false);
  const resultReady = Boolean(resultCode);

  const serverUrl = (
    import.meta.env.VITE_SERVER_URL || (import.meta.env.DEV ? "http://localhost:5000" : "https://shrink-url-six.vercel.app")
  ).replace(/\/+$/, "");

  const shortUrl = resultReady
    ? `${serverUrl}/${resultCode}`
    : "";

  async function copyShortUrl() {
    try {
      await navigator.clipboard.writeText(shortUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for browsers where Clipboard API is unavailable.
      const input = document.createElement("textarea");
      input.value = shortUrl;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();

      const successful = document.execCommand("copy");
      document.body.removeChild(input);

      setCopied(successful);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <div
      className="smash-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && resultReady) {
          onClose();
        }
      }}
    >
      <div
        className={`smash-scene ${resultReady ? "smash-complete" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Your shortened link"
      >
        <button
          type="button"
          className="smash-close"
          onClick={onClose}
          aria-label="Close popup"
          title="Close"
        >
          <X size={20} />
        </button>

        <div className="scene-label">
          {resultReady
            ? "LINK CREATED SUCCESSFULLY"
            : "LINKLITE SMASH LAB"}
        </div>

        <div className="smash-stage">
          <div className="url-plank">
            <Link2 size={17} />
            <span title={originalUrl}>{originalUrl}</span>
          </div>

          <div className="broken-piece broken-left">
            <span>
              {originalUrl.slice(0, Math.ceil(originalUrl.length / 2))}
            </span>
          </div>

          <div className="broken-piece broken-right">
            <span>
              {originalUrl.slice(Math.ceil(originalUrl.length / 2))}
            </span>
          </div>

          <div className="real-hammer" aria-hidden="true">
            <div className="hammer-handle" />
            <div className="hammer-head">
              <div className="hammer-face" />
            </div>
          </div>

          <div className="impact-burst" aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) => (
              <i key={index} />
            ))}
          </div>

          <div className="debris debris-one" />
          <div className="debris debris-two" />
          <div className="debris debris-three" />
          <div className="debris debris-four" />

          {resultReady && (
            <div className="forged-result">
              <div className="result-check">
                <Check size={24} />
              </div>

              <span className="result-label">
                YOUR NEW SHORT LINK
              </span>

              <a
                className="forged-url"
                href={shortUrl}
                target="_blank"
                rel="noreferrer"
              >
                {shortUrl}
              </a>

              <span className="result-caption">
                Long link destroyed. Short link forged.
              </span>

              <div className="forged-actions">
                <button
                  type="button"
                  className="copy-forged-url"
                  onClick={copyShortUrl}
                >
                  {copied ? <Check size={17} /> : <Copy size={17} />}
                  {copied ? "Copied!" : "Copy short link"}
                </button>

                <button
                  type="button"
                  className="popup-done-button"
                  onClick={onClose}
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="scene-caption">
          {resultReady
            ? "Ready to copy, share, and track."
            : "Stand back… impact imminent!"}
        </p>

        {!resultReady && (
          <div className="smash-loading">
            <span />
            Forging your short link...
          </div>
        )}
      </div>
    </div>
  );
}


function Stat({ label, value, hint }) {
  return <article className="ll2-stat"><span>{label}</span><strong>{Number(value || 0).toLocaleString()}</strong><small>{hint}</small></article>;
}

function Pager({ data, onChange }) {
  if (!data || data.totalPages <= 1) return null;
  return <div className="ll2-pager"><span>Page {data.page} of {data.totalPages} · {data.total} results</span><div><button disabled={data.page <= 1} onClick={() => onChange(data.page - 1)}>Previous</button><button disabled={data.page >= data.totalPages} onClick={() => onChange(data.page + 1)}>Next</button></div></div>;
}

export default function Dashboard({ token, user }) {
  const [page, setPage] = useState("overview");
  const [links, setLinks] = useState([]);
  const [publicLinks, setPublicLinks] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [publicPagination, setPublicPagination] = useState(null);
  const [collections, setCollections] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [isSmashing, setIsSmashing] = useState(false);
  const [smashOriginalUrl, setSmashOriginalUrl] = useState("");
  const [shortenedCode, setShortenedCode] = useState("");
  const [aliasState, setAliasState] = useState({ status: "idle", message: "Leave blank for a random alias." });
  const [search, setSearch] = useState("");
  const [visibilityFilter, setVisibilityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("newest");
  const [collectionFilter, setCollectionFilter] = useState("");
  const [myPage, setMyPage] = useState(1);
  const [explorePage, setExplorePage] = useState(1);

  const [originalUrl, setOriginalUrl] = useState("");
  const [alias, setAlias] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [visibility, setVisibility] = useState("private");
  const [collectionId, setCollectionId] = useState("");
  const [password, setPassword] = useState("");
  const [maxClicks, setMaxClicks] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [newCollection, setNewCollection] = useState("");
  const [editingLink, setEditingLink] = useState(null);
  const [editForm, setEditForm] = useState({ originalUrl: "", code: "", expiresAt: "", maxClicks: "" });
  const [savingEdit, setSavingEdit] = useState(false);

  const loadCollections = useCallback(async () => {
    const data = await api("/collections", { token });
    setCollections(data.collections || []);
  }, [token]);

  const loadMine = useCallback(async () => {
    const params = new URLSearchParams({ page: String(myPage), limit: String(PAGE_SIZE), sort });
    if (search.trim()) params.set("q", search.trim());
    if (visibilityFilter !== "all") params.set("visibility", visibilityFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (collectionFilter) params.set("collectionId", collectionFilter);
    const data = await api(`/urls/my?${params.toString()}`, { token });
    setLinks(data.links || []);
    setPagination(data.pagination || null);
  }, [token, myPage, search, visibilityFilter, statusFilter, sort, collectionFilter]);

  const loadPublic = useCallback(async () => {
    const params = new URLSearchParams({ page: String(explorePage), limit: String(PAGE_SIZE), sort });
    if (search.trim()) params.set("q", search.trim());
    const data = await api(`/urls/public?${params.toString()}`);
    setPublicLinks(data.links || []);
    setPublicPagination(data.pagination || null);
  }, [explorePage, search, sort]);

  const loadAnalytics = useCallback(async () => {
    const data = await api("/urls/analytics", { token });
    setAnalytics(data);
  }, [token]);

  const refreshCurrent = useCallback(async () => {
    setError("");
    try {
      await Promise.all([loadMine(), loadCollections()]);
      if (page === "explore" || page === "overview") await loadPublic();
      if (page === "analytics") await loadAnalytics();
    } catch (err) { setError(err.message); }
  }, [loadMine, loadCollections, loadPublic, loadAnalytics, page]);

  useEffect(() => {
    const normalized = alias.trim().toLowerCase();
    if (!normalized) { setAliasState({ status: "idle", message: "Leave blank for a random alias." }); return; }
    if (!/^[a-zA-Z0-9_-]{3,30}$/.test(normalized)) { setAliasState({ status: "invalid", message: "Use 3–30 letters, numbers, hyphens or underscores." }); return; }
    let cancelled = false;
    setAliasState({ status: "checking", message: "Checking alias availability…" });
    const timer = window.setTimeout(() => {
      api(`/urls/check-alias?alias=${encodeURIComponent(normalized)}`, { token })
        .then(data => { if (!cancelled) setAliasState({ status: data.available ? "available" : "taken", message: data.message }); })
        .catch(err => { if (!cancelled) setAliasState({ status: "invalid", message: err.message }); });
    }, 350);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [alias, token]);

  useEffect(() => { loadMine().catch(err => setError(err.message)); }, [loadMine]);
  useEffect(() => { loadCollections().catch(err => setError(err.message)); }, [loadCollections]);
  useEffect(() => {
    if (page === "explore" || page === "overview") loadPublic().catch(err => setError(err.message));
    if (page === "analytics") loadAnalytics().catch(err => setError(err.message));
  }, [page, loadPublic, loadAnalytics]);

  async function createLink(event) {
    event.preventDefault(); setError(""); setNotice("");
    if (!originalUrl.trim()) return setError("Enter a destination URL.");
    if (password && password.length < 4) return setError("Link password must contain at least 4 characters.");
    if (alias.trim() && aliasState.status !== "available") return setError("Choose an available custom alias or leave it blank.");
    setBusy(true); setSmashOriginalUrl(originalUrl.trim()); setShortenedCode(""); setIsSmashing(true);
    try {
      const created = await api("/urls", { token, method: "POST", body: {
        originalUrl: originalUrl.trim(), alias: alias.trim(), title, description,
        tags: tags.split(",").map(x => x.trim()).filter(Boolean), visibility,
        collectionId: collectionId || null, password: password || undefined,
        maxClicks: maxClicks ? Number(maxClicks) : null,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null
      } });
      setShortenedCode(created?.link?.code || "");
      setOriginalUrl(""); setAlias(""); setTitle(""); setDescription(""); setTags("");
      setVisibility("private"); setCollectionId(""); setPassword(""); setMaxClicks(""); setExpiresAt("");
      setNotice("Your link was created successfully."); setMyPage(1);
      await Promise.all([loadMine(), loadPublic(), loadAnalytics()]);
    } catch (err) { setError(err.message); setIsSmashing(false); }
    finally { setBusy(false); }
  }

  function openEditLink(link) {
    const localDateTime = link.expiresAt ? (() => {
      const date = new Date(link.expiresAt);
      const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
      return local.toISOString().slice(0, 16);
    })() : "";
    setEditingLink(link);
    setEditForm({ originalUrl: link.originalUrl || "", code: link.code || "", expiresAt: localDateTime, maxClicks: link.maxClicks == null ? "" : String(link.maxClicks) });
    setError("");
  }

  async function saveEditedLink(event) {
    event.preventDefault();
    if (!editingLink) return;
    setError(""); setNotice("");
    if (!/^https?:\/\//i.test(editForm.originalUrl.trim())) return setError("Destination must start with http:// or https://.");
    if (!/^[a-zA-Z0-9_-]{3,30}$/.test(editForm.code.trim())) return setError("Short URL alias must contain 3–30 letters, numbers, hyphens or underscores.");
    if (editForm.maxClicks && (!Number.isInteger(Number(editForm.maxClicks)) || Number(editForm.maxClicks) < 1 || Number(editForm.maxClicks) > 10000)) return setError("Maximum clicks must be between 1 and 10,000.");
    setSavingEdit(true);
    try {
      await api(`/urls/${editingLink._id}`, { token, method: "PATCH", body: {
        originalUrl: editForm.originalUrl.trim(), code: editForm.code.trim().toLowerCase(),
        expiresAt: editForm.expiresAt ? new Date(editForm.expiresAt).toISOString() : null,
        maxClicks: editForm.maxClicks ? Number(editForm.maxClicks) : null
      } });
      setEditingLink(null);
      setNotice("Link updated. The short URL and expiry settings are saved.");
      await Promise.all([loadMine(), loadPublic(), loadAnalytics()]);
    } catch (err) { setError(err.message); }
    finally { setSavingEdit(false); }
  }

  async function deleteLink(id) {
    if (!window.confirm("Delete this shortened link?")) return;
    try { await api(`/urls/${id}`, { token, method: "DELETE" }); await refreshCurrent(); }
    catch (err) { setError(err.message); }
  }

  async function changeVisibility(link, next) {
    try {
      await api(`/urls/${link._id}`, { token, method: "PATCH", body: { visibility: next } });
      setNotice(`Link is now ${next}.`); await Promise.all([loadMine(), loadPublic()]);
    } catch (err) { setError(err.message); }
  }

  async function createCollection(event) {
    event.preventDefault();
    if (!newCollection.trim()) return;
    try {
      await api("/collections", { token, method: "POST", body: { name: newCollection.trim() } });
      setNewCollection(""); await loadCollections(); setNotice("Collection created.");
    } catch (err) { setError(err.message); }
  }

  async function deleteCollection(id) {
    if (!window.confirm("Delete this collection? Links will remain in My Links.")) return;
    try { await api(`/collections/${id}`, { token, method: "DELETE" }); await loadCollections(); await loadMine(); }
    catch (err) { setError(err.message); }
  }

  const totalMyClicks = useMemo(() => links.reduce((sum, item) => sum + (item.clicks || 0), 0), [links]);
  const summary = analytics?.summary || {};

  function renderLinks(items, isPublic = false) {
    if (!items.length) return <div className="ll2-empty"><Link2 size={28}/><strong>No links found</strong><span>{isPublic ? "Public links shared by the community will appear here." : "Create a link or change your search filters."}</span></div>;
    return <div className="link-list">{items.map(link => <div className="ll2-link-wrap" key={link._id}>
      <LinkCard link={link} onDelete={isPublic ? null : deleteLink} onEdit={isPublic ? null : openEditLink}/>
      <div className="ll2-link-tools">
        <span className={`ll2-pill ${link.visibility === "public" ? "public" : "private"}`}>{link.visibility === "public" ? <Globe2 size={13}/> : <LockKeyhole size={13}/>} {link.visibility || (isPublic ? "public" : "private")}</span>
        {link.passwordHash || link.hasPassword ? <span className="ll2-pill protected"><ShieldCheck size={13}/> Password protected</span> : null}
        {link.collectionId?.name ? <span className="ll2-pill"><Folder size={13}/>{link.collectionId.name}</span> : null}
        {link.tags?.map(tag => <span className="ll2-tag" key={tag}>#{tag}</span>)}
        {!isPublic && <button className="ll2-text-button" onClick={() => changeVisibility(link, link.visibility === "public" ? "private" : "public")}>Make {link.visibility === "public" ? "private" : "public"}</button>}
      </div>
    </div>)}</div>;
  }

  function renderSearchControls(explore = false) {
    return <div className="ll2-filters">
      <label className="ll2-search"><Search size={17}/><input value={search} onChange={e => { setSearch(e.target.value); setMyPage(1); setExplorePage(1); }} placeholder="Search title, alias, URL or tags..."/></label>
      {!explore && <>
        <select value={visibilityFilter} onChange={e => setVisibilityFilter(e.target.value)}><option value="all">All visibility</option><option value="private">Private</option><option value="public">Public</option></select>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="expired">Expired</option><option value="deactivated">Deactivated</option></select>
        <select value={collectionFilter} onChange={e => setCollectionFilter(e.target.value)}><option value="">All collections</option>{collections.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
      </>}
      <select value={sort} onChange={e => setSort(e.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="clicks">Most clicks</option></select>
    </div>;
  }

  return <section className="ll2-dashboard">
    <nav className="ll2-topnav" aria-label="Workspace navigation">
      <div className="ll2-topnav-label">WORKSPACE</div>
      <div className="ll2-topnav-items">{NAV.map(item => { const Icon = item.icon; return <button key={item.id} className={`ll2-nav-item ${page === item.id ? "selected" : ""}`} onClick={() => { setPage(item.id); setError(""); }}><Icon size={17}/><span>{item.label}</span>{item.id === "explore" && <span className="ll2-nav-dot"/>}</button>; })}</div>
      <div className="ll2-topnav-note"><ShieldCheck size={15}/><span>Private links stay out of public discovery</span></div>
    </nav>
    <div className="ll2-heading"><div><p className="welcome-kicker">LINKLITE WORKSPACE</p><h1>Welcome back, {user?.name?.split(" ")[0] || "there"}</h1><p>Shorten, organize, discover and understand your links.</p></div><button className="ll2-refresh" onClick={refreshCurrent}><RefreshCw size={16}/> Refresh</button></div>
    <div className="ll2-layout">
      <div className="ll2-content">
        {error && <div className="ll2-alert error"><span>{error}</span><button onClick={() => setError("")}><X size={16}/></button></div>}
        {notice && <div className="ll2-alert success"><span>{notice}</span><button onClick={() => setNotice("")}><X size={16}/></button></div>}

        {page === "overview" && <>
          <div className="ll2-stats"><Stat label="TOTAL LINKS" value={summary.totalLinks ?? pagination?.total ?? 0} hint="Links you have created"/><Stat label="TOTAL CLICKS" value={summary.totalClicks ?? totalMyClicks} hint="Tracked visits across your links"/><Stat label="PUBLIC LINKS" value={summary.publicLinks ?? 0} hint="Visible in Explore"/><Stat label="PRIVATE LINKS" value={summary.privateLinks ?? 0} hint="Only visible in your workspace"/></div>
          <section className="ll2-panel"><div className="ll2-section-head"><div><span className="ll2-eyebrow">CREATE SOMETHING SHORT</span><h2>Create a short link</h2><p>Choose who can discover it and add access limits.</p></div><span className="ll2-create-icon"><Plus size={20}/></span></div>
            <form className="ll2-form" onSubmit={createLink}>
              <label>Destination URL<input type="url" required value={originalUrl} onChange={e => setOriginalUrl(e.target.value)} placeholder="https://example.com/your/long/link"/></label>
              <div className="ll2-two-col"><label>Link title <span>(optional)</span><input value={title} onChange={e => setTitle(e.target.value)} maxLength={120} placeholder="e.g. My portfolio"/></label><label>Custom alias <span>(optional)</span><input value={alias} onChange={e => setAlias(e.target.value)} maxLength={30} placeholder="my-portfolio"/><small className={`alias-feedback ${aliasState.status}`}>{aliasState.message}</small></label></div>
              <label>Description <span>(optional)</span><textarea value={description} onChange={e => setDescription(e.target.value)} maxLength={500} rows={2} placeholder="What is this link about?"/></label>
              <div className="ll2-two-col"><label>Tags <span>(comma separated)</span><input value={tags} onChange={e => setTags(e.target.value)} placeholder="work, portfolio, project"/></label><label>Save to collection<select value={collectionId} onChange={e => setCollectionId(e.target.value)}><option value="">No collection</option>{collections.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select></label></div>
              <div className="ll2-two-col"><label>Visibility<select value={visibility} onChange={e => setVisibility(e.target.value)}><option value="private">Private · hidden from Explore</option><option value="public">Public · listed in Explore</option></select><small className="ll2-field-help">Private links are not listed publicly, but anyone who already has the short URL can still open it. Add a password to restrict destination access.</small></label><label>Link password <span>(optional, 4–72 chars)</span><input type="password" value={password} onChange={e => setPassword(e.target.value)} minLength={4} maxLength={72} placeholder="Protect destination with a password"/></label></div>
              <div className="ll2-two-col"><label>Maximum clicks <span>(optional)</span><input type="number" min="1" max="10000" value={maxClicks} onChange={e => setMaxClicks(e.target.value)} placeholder="Unlimited"/></label><label>Expires at <span>(optional)</span><input type="datetime-local" value={expiresAt} onChange={e => setExpiresAt(e.target.value)}/></label></div>
              <button className="ll2-primary" type="submit" disabled={busy}>{busy ? "Creating link..." : "Create LinkLite URL"}<Plus size={17}/></button>
            </form>
          </section>
          <div className="ll2-section-head compact"><div><h2>Recently created links</h2><p>Your latest links and their privacy settings.</p></div><button className="ll2-text-button" onClick={() => setPage("my")}>View all links →</button></div>
          {renderLinks(links.slice(0, 4))}
        </>}

        {page === "my" && <><div className="ll2-page-title"><div><span className="ll2-eyebrow">YOUR LIBRARY</span><h2>My Links</h2><p>Search, filter, sort and manage all your shortened links.</p></div><span className="ll2-count">{pagination?.total ?? 0} links</span></div>{renderSearchControls(false)}{renderLinks(links)}<Pager data={pagination} onChange={setMyPage}/></>}

        {page === "explore" && <><div className="ll2-page-title"><div><span className="ll2-eyebrow">COMMUNITY DISCOVERY</span><h2>Explore Public Links</h2><p>Discover links that their owners have explicitly shared publicly.</p></div><span className="ll2-count">{publicPagination?.total ?? 0} public</span></div>{renderSearchControls(true)}{renderLinks(publicLinks, true)}<Pager data={publicPagination} onChange={setExplorePage}/></>}

        {page === "collections" && <><div className="ll2-page-title"><div><span className="ll2-eyebrow">ORGANIZE YOUR LINKS</span><h2>Collections</h2><p>Group related links into folders. Deleting a folder never deletes its links.</p></div></div><form className="ll2-collection-create" onSubmit={createCollection}><input value={newCollection} onChange={e => setNewCollection(e.target.value)} placeholder="New collection name" maxLength={60}/><button className="ll2-primary" type="submit"><Plus size={16}/> Create collection</button></form><div className="ll2-collection-grid">{collections.map(c => <article className="ll2-collection-card" key={c._id}><div className="ll2-collection-icon"><Folder size={22}/></div><div className="ll2-collection-info"><strong>{c.name}</strong><span>{c.linkCount || 0} links</span></div><button title="Rename collection" onClick={async () => { const name = window.prompt("New collection name", c.name); if (name && name.trim()) { try { await api(`/collections/${c._id}`, { token, method: "PATCH", body: { name: name.trim() } }); await loadCollections(); } catch (err) { setError(err.message); } } }}>Rename</button><button title="Delete collection" onClick={() => deleteCollection(c._id)}><Trash2 size={17}/></button></article>)}{!collections.length && <div className="ll2-empty"><Folder size={28}/><strong>No collections yet</strong><span>Create a folder to organize your links.</span></div>}</div></>}

        {page === "analytics" && <><div className="ll2-page-title"><div><span className="ll2-eyebrow">PERFORMANCE</span><h2>Analytics</h2><p>Click events recorded by LinkLite. No raw visitor IP addresses are stored.</p></div></div><div className="ll2-stats"><Stat label="TOTAL LINKS" value={summary.totalLinks}/><Stat label="TOTAL CLICKS" value={summary.totalClicks}/><Stat label="PUBLIC LINKS" value={summary.publicLinks}/><Stat label="PRIVATE LINKS" value={summary.privateLinks}/></div><div className="ll2-analytics-grid"><section className="ll2-panel"><h3>Clicks · last 30 days</h3>{(analytics?.daily || []).length ? <div className="ll2-bars">{analytics.daily.map(d => <div className="ll2-bar-item" key={d._id} title={`${d._id}: ${d.clicks} clicks`}><div style={{ height: `${Math.max(5, d.clicks / Math.max(...analytics.daily.map(x => x.clicks), 1) * 100)}%` }}/><span>{d._id.slice(5)}</span></div>)}</div> : <p className="ll2-muted">No click events recorded in the last 30 days.</p>}</section><section className="ll2-panel"><h3>Devices</h3>{(analytics?.devices || []).map(d => <div className="ll2-breakdown" key={d._id}><span>{d._id}</span><strong>{d.clicks}</strong></div>)}{!analytics?.devices?.length && <p className="ll2-muted">No device data yet.</p>}</section><section className="ll2-panel"><h3>Browsers</h3>{(analytics?.browsers || []).map(d => <div className="ll2-breakdown" key={d._id}><span>{d._id}</span><strong>{d.clicks}</strong></div>)}{!analytics?.browsers?.length && <p className="ll2-muted">No browser data yet.</p>}</section><section className="ll2-panel"><h3>Top referrers</h3>{(analytics?.referrers || []).map(d => <div className="ll2-breakdown" key={d._id}><span>{d._id}</span><strong>{d.clicks}</strong></div>)}{!analytics?.referrers?.length && <p className="ll2-muted">No referrer data yet.</p>}</section><section className="ll2-panel"><h3>Top links</h3>{(analytics?.topLinks || []).map(l => <div className="ll2-breakdown" key={l._id}><span>{l.title || l.code}</span><strong>{l.clicks}</strong></div>)}{!analytics?.topLinks?.length && <p className="ll2-muted">Create and share links to see performance.</p>}</section></div></>}
      </div>
    </div>
    {editingLink && <div className="ll2-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !savingEdit) setEditingLink(null); }}><section className="ll2-edit-modal" role="dialog" aria-modal="true" aria-labelledby="ll2-edit-title"><div className="ll2-edit-head"><div className="ll2-create-icon"><Pencil size={19}/></div><div><span className="ll2-eyebrow">UPDATE YOUR LINK</span><h2 id="ll2-edit-title">Edit short link</h2><p>Change the destination, alias or access limits.</p></div><button type="button" className="ll2-modal-close" onClick={() => setEditingLink(null)} aria-label="Close edit dialog"><X size={19}/></button></div><form className="ll2-form" onSubmit={saveEditedLink}><label>Destination URL<input type="url" required value={editForm.originalUrl} onChange={e => setEditForm(v => ({...v, originalUrl:e.target.value}))} placeholder="https://example.com"/></label><label>Short URL alias<input required minLength={3} maxLength={30} value={editForm.code} onChange={e => setEditForm(v => ({...v, code:e.target.value}))} placeholder="my-short-link"/><small className="ll2-field-help">Changing the alias changes the public short URL. The old alias will stop working.</small></label><div className="ll2-two-col"><label>Expiry date &amp; time <span>(leave blank for no expiry)</span><input type="datetime-local" value={editForm.expiresAt} min={new Date(Date.now() - new Date().getTimezoneOffset()*60000).toISOString().slice(0,16)} onChange={e => setEditForm(v => ({...v, expiresAt:e.target.value}))}/></label><label>Maximum clicks <span>(leave blank for unlimited)</span><input type="number" min="1" max="10000" value={editForm.maxClicks} onChange={e => setEditForm(v => ({...v, maxClicks:e.target.value}))} placeholder="Unlimited"/></label></div><div className="ll2-edit-note"><Clock3 size={16}/><span>Saving a new future expiry or click limit reactivates the link. Its click counter is preserved; raise the limit above its current clicks or clear it to remove the cap.</span></div><div className="ll2-edit-actions"><button type="button" className="ll2-secondary" disabled={savingEdit} onClick={() => setEditingLink(null)}>Cancel</button><button type="submit" className="ll2-primary" disabled={savingEdit}>{savingEdit ? "Saving changes…" : "Save changes"}<Check size={16}/></button></div></form></section></div>}
    {isSmashing && <SmashAnimation originalUrl={smashOriginalUrl} resultCode={shortenedCode} onClose={() => { setIsSmashing(false); setShortenedCode(""); }}/>}
  </section>;
}
