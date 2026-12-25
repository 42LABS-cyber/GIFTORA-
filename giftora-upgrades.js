/* Giftora upgrades integration
 * Load after the existing Supabase client is initialized:
 * <script src="/giftora-upgrades.js"></script>
 * Set window.GIFTORA_SUPABASE to the existing Supabase client instance if it is not
 * already exposed as window.supabaseClient or window.supabase.
 */
(() => {
  const db = window.GIFTORA_SUPABASE || window.supabaseClient || window.supabase;
  if (!db || typeof db.from !== "function" || typeof db.rpc !== "function") {
    console.warn("[Giftora] Upgrades not mounted: expose the existing Supabase client as window.GIFTORA_SUPABASE.");
    return;
  }
  if (document.getElementById("giftora-upgrades")) return;

  const WA_URL = "https://wa.me/263787089348?text=Hello%20Giftora%2C%20I%20have%20a%20suggestion%20about%20Giftora.";
  const style = document.createElement("style");
  style.textContent = `
    #giftora-upgrades{position:fixed;right:16px;bottom:16px;z-index:99999;font:14px/1.45 system-ui,sans-serif;color:#eaf6ff}
    #giftora-upgrades *{box-sizing:border-box}
    #giftora-upgrades .g-launch{border:1px solid #20d9ff;background:linear-gradient(135deg,#071a35,#17104a);color:#fff;border-radius:999px;padding:13px 18px;font-weight:800;box-shadow:0 0 24px #00cfff55;cursor:pointer}
    #giftora-upgrades .g-panel{display:none;width:min(390px,calc(100vw - 24px));max-height:min(78vh,720px);overflow:auto;margin-bottom:10px;padding:16px;border:1px solid #1ebee9;border-radius:18px;background:linear-gradient(160deg,#061326f5,#100d2df5);box-shadow:0 16px 55px #000b}
    #giftora-upgrades.open .g-panel{display:block}
    #giftora-upgrades .g-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px}
    #giftora-upgrades h2{font-size:18px;margin:0;color:#66e6ff}
    #giftora-upgrades h3{font-size:14px;color:#b6eaff;margin:15px 0 7px}
    #giftora-upgrades .g-close{background:none;border:0;color:#fff;font-size:22px;cursor:pointer}
    #giftora-upgrades button,#giftora-upgrades a.g-link{border:1px solid #258ab2;border-radius:10px;background:#102b4b;color:#f4fbff;padding:9px 11px;font-weight:700;cursor:pointer;text-decoration:none;display:inline-block}
    #giftora-upgrades button:disabled{opacity:.5;cursor:not-allowed}
    #giftora-upgrades .g-primary{background:linear-gradient(100deg,#087fae,#4b39a5);border-color:#49d9ff}
    #giftora-upgrades .g-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
    #giftora-upgrades .g-card{padding:10px;margin:7px 0;border:1px solid #1c4265;border-radius:12px;background:#071b31}
    #giftora-upgrades .g-muted{color:#9ab7ca;font-size:12px}
    #giftora-upgrades .g-list{max-height:180px;overflow:auto}
    #giftora-upgrades .g-status{min-height:18px;margin-top:8px;color:#7fe9c2;font-size:12px}
    #giftora-upgrades .g-points{font-size:24px;font-weight:900;color:#76edff}
  `;
  document.head.appendChild(style);

  const root = document.createElement("section");
  root.id = "giftora-upgrades";
  root.innerHTML = `
    <div class="g-panel" role="dialog" aria-label="Giftora rewards and events">
      <div class="g-head"><h2>GIFTORA REWARDS</h2><button class="g-close" aria-label="Close">×</button></div>
      <div class="g-card"><div class="g-muted">YOUR SPIN POINTS</div><div class="g-points" id="g-points">—</div><div class="g-muted" id="g-user">Sign in to collect rewards</div></div>
      <h3>Earn spin points</h3>
      <div class="g-row"><button class="g-primary" id="g-share">Share Giftora · +5</button><button id="g-claim">Claim 4 points</button></div>
      <div class="g-muted" id="g-timer">Checking claim availability…</div>
      <div class="g-status" id="g-status" aria-live="polite"></div>
      <h3>Events · Upcoming / Live / Past</h3><div class="g-list" id="g-events"><div class="g-muted">Loading events…</div></div>
      <h3>Recent winners</h3><div class="g-list" id="g-winners"><div class="g-muted">Loading winners…</div></div>
      <h3>Your referral link</h3><div class="g-card"><div class="g-muted" id="g-ref">Loading your referral code…</div><button id="g-copy-ref">Copy referral link</button></div>
      <a class="g-link" href="${WA_URL}" target="_blank" rel="noopener">Suggestions / Contact Giftora</a>
    </div>
    <button class="g-launch" type="button">✦ Rewards & Events</button>`;
  document.body.appendChild(root);

  const $ = (id) => root.querySelector("#" + id);
  const status = (message, bad = false) => { $("g-status").textContent = message; $("g-status").style.color = bad ? "#ff9eac" : "#7fe9c2"; };
  const launch = root.querySelector(".g-launch");
  launch.addEventListener("click", () => root.classList.toggle("open"));
  root.querySelector(".g-close").addEventListener("click", () => root.classList.remove("open"));

  let user = null, profile = null, nextClaimAt = null, timerHandle = null;
  const fmt = (value) => new Date(value).toLocaleString();
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

  async function refreshPoints() {
    if (!user) return;
    const { data, error } = await db.from("giftora_points_ledger").select("points_delta").eq("user_id", user.id);
    if (error) throw error;
    $("g-points").textContent = (data || []).reduce((sum, row) => sum + Number(row.points_delta || 0), 0);
  }

  async function loadProfile() {
    const { data, error } = await db.from("giftora_profiles").select("display_name,referral_code").eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    profile = data;
    $("g-user").textContent = profile?.display_name || user.email || "Signed in";
    const referral = profile?.referral_code ? location.origin + location.pathname + "?ref=" + encodeURIComponent(profile.referral_code) : "";
    $("g-ref").textContent = referral || "Referral code not available yet.";
    $("g-copy-ref").disabled = !referral;
    await refreshPoints();
  }

  function renderTimer() {
    if (timerHandle) clearInterval(timerHandle);
    const tick = () => {
      if (!nextClaimAt) { $("g-timer").textContent = "Claim available when signed in."; return; }
      const ms = Math.max(0, nextClaimAt - Date.now());
      const mins = Math.floor(ms / 60000), secs = Math.floor(ms % 60000 / 1000);
      $("g-timer").textContent = ms ? "Next 4-point claim in " + mins + "m " + String(secs).padStart(2,"0") + "s" : "Your 4 points are ready to claim.";
      $("g-claim").disabled = !user || ms > 0;
    };
    tick(); timerHandle = setInterval(tick, 1000);
  }

  async function loadClaimTime() {
    if (!user) return;
    const { data, error } = await db.from("giftora_points_ledger").select("created_at").eq("user_id", user.id).eq("reason", "timer_reward").order("created_at", {ascending:false}).limit(1);
    if (error) throw error;
    nextClaimAt = data?.length ? new Date(data[0].created_at).getTime() + 30 * 60 * 1000 : Date.now();
    renderTimer();
  }

  async function loadEvents() {
    const { data, error } = await db.from("giftora_events").select("id,name,description,starts_at,ends_at,status").in("status",["scheduled","live","ended"]).order("starts_at",{ascending:false});
    if (error) throw error;
    const now = Date.now();
    $("g-events").innerHTML = (data || []).map(e => {
      const start = new Date(e.starts_at).getTime(), end = new Date(e.ends_at).getTime();
      const label = e.status === "ended" || end < now ? "PAST" : e.status === "live" && start <= now && end >= now ? "LIVE" : start > now ? "UPCOMING" : e.status.toUpperCase();
      return '<div class="g-card"><strong>' + esc(e.name) + '</strong> <span class="g-muted">· ' + label + '</span><div class="g-muted">' + esc(e.description || "") + '</div><div class="g-muted">' + fmt(e.starts_at) + ' — ' + fmt(e.ends_at) + '</div></div>';
    }).join("") || '<div class="g-muted">No events have been published yet.</div>';
  }

  async function loadWinners() {
    const { data, error } = await db.from("giftora_wins").select("created_at,user_id,gift_id,event_id").order("created_at",{ascending:false}).limit(20);
    if (error) throw error;
    const wins = data || [];
    const ids = [...new Set(wins.map(w=>w.user_id).filter(Boolean))];
    const gifts = [...new Set(wins.map(w=>w.gift_id).filter(Boolean))];
    const [p,g] = await Promise.all([
      ids.length ? db.from("giftora_profiles").select("user_id,display_name").in("user_id",ids) : Promise.resolve({data:[]}),
      gifts.length ? db.from("giftora_gifts").select("id,title").in("id",gifts) : Promise.resolve({data:[]})
    ]);
    if (p.error) throw p.error; if (g.error) throw g.error;
    const names = Object.fromEntries((p.data||[]).map(x=>[x.user_id,x.display_name]));
    const titles = Object.fromEntries((g.data||[]).map(x=>[x.id,x.title]));
    $("g-winners").innerHTML = wins.map(w=>'<div class="g-card"><strong>'+esc(names[w.user_id] || "Giftora player")+'</strong><div class="g-muted">Won: '+esc(titles[w.gift_id] || "Gift")+' · '+fmt(w.created_at)+'</div></div>').join("") || '<div class="g-muted">No winners recorded yet.</div>';
  }

  $("g-share").addEventListener("click", async () => {
    if (!user) return status("Please sign in first.", true);
    const shareUrl = location.origin + location.pathname + (profile?.referral_code ? "?ref="+encodeURIComponent(profile.referral_code) : "");
    try {
      const { data, error } = await db.rpc("giftora_claim_share_points");
      if (error) throw error;
      const text = "Join me on Giftora and try your luck at winning gifts! " + shareUrl;
      if (navigator.share) await navigator.share({title:"Giftora",text,url:shareUrl}).catch(()=>{});
      else if (navigator.clipboard) await navigator.clipboard.writeText(text);
      status("5 spin points awarded. Share your referral link!");
      await refreshPoints();
    } catch (e) { status(e.message || "Could not award sharing points.", true); }
  });

  $("g-claim").addEventListener("click", async () => {
    if (!user) return status("Please sign in first.", true);
    try {
      const { data, error } = await db.rpc("giftora_claim_timer_points");
      if (error) throw error;
      status("You claimed " + data + " spin points!");
      await Promise.all([refreshPoints(),loadClaimTime()]);
    } catch (e) { status(e.message || "Your claim is not ready yet.", true); await loadClaimTime().catch(()=>{}); }
  });

  $("g-copy-ref").addEventListener("click", async () => {
    const value = profile?.referral_code ? location.origin + location.pathname + "?ref=" + encodeURIComponent(profile.referral_code) : "";
    if (!value) return;
    try { await navigator.clipboard.writeText(value); status("Referral link copied."); }
    catch { status("Clipboard unavailable on this browser.", true); }
  });

  async function applyReferral() {
    const code = new URLSearchParams(location.search).get("ref");
    if (!code || !user) return;
    const { error } = await db.rpc("giftora_apply_referral",{p_referral_code:code});
    if (error && !/already credited/i.test(error.message || "")) status("Referral: " + error.message, true);
    else status("Referral recorded. The inviter receives 10 points after successful registration.");
  }

  async function onAuth(session) {
    user = session?.user || null;
    $("g-claim").disabled = !user;
    $("g-share").disabled = !user;
    if (!user) {
      $("g-user").textContent = "Sign in to collect rewards";
      $("g-points").textContent = "—";
      $("g-ref").textContent = "Sign in to view your referral link.";
      nextClaimAt = null; renderTimer(); return;
    }
    try {
      await loadProfile();
      await applyReferral();
      await loadClaimTime();
    } catch(e) { status(e.message || "Could not load your rewards.", true); }
  }

  Promise.all([loadEvents(),loadWinners()]).catch(e=>console.warn("[Giftora] Public lists:",e.message));
  db.auth.getSession().then(({data})=>onAuth(data?.session)).catch(()=>{});
  db.auth.onAuthStateChange((_event,session)=>{ onAuth(session); });
})();
