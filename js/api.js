/* Kemet API client.
 *
 * This file replaces the Supabase client library the site used to load. It offers the same
 * call shapes the pages already use (sb.from("listings").select("*").eq("city","Cairo")),
 * but every call now goes to our own Laravel API at window.APP_CONFIG.API_URL.
 *
 * Nothing here hides data: the API decides what a request may see, using the same rules the
 * old database policies had. This file only turns the familiar chain into HTTP requests.
 */
(function () {
  "use strict";

  var CFG = window.APP_CONFIG || {};
  // API_URL is the API host; every route lives under /api on it.
  var BASE = (CFG.API_URL || "").replace(/\/$/, "");
  if (BASE && !/\/api$/.test(BASE)) BASE += "/api";
  // Where the login token is kept. The admin console uses its own key, so an admin
  // session and a tourist session in the same browser do not overwrite each other.
  // Read the key from the live config on every call: the admin console sets its own key
  // (kemet-admin-token) after this file loads, and a cached copy would make the admin and
  // tourist sessions overwrite each other.
  function tokenKey() { return (window.APP_CONFIG && window.APP_CONFIG.TOKEN_KEY) || "kemet_token"; }
  function token() { try { return localStorage.getItem(tokenKey()) || null; } catch (e) { return null; } }
  function setToken(t) { try { t ? localStorage.setItem(tokenKey(), t) : localStorage.removeItem(tokenKey()); } catch (e) {} }


  // Public URL of a file in one of our own storage buckets. The site used to read
  // these from Supabase; after the move to our API the same file lives under /api/storage.
  window.apiStorageUrl = function (bucket, path) {
    if (!path) return "";
    if (bucket === undefined) { path = bucket; bucket = "listing-photos"; }
    var base = (CFG.API_URL || "").replace(/\/$/, "");
    if (base && !/\/api$/.test(base)) base += "/api";
    return base + "/storage/" + bucket + "/" + String(path).replace(/^\/+/, "");
  };
  function headers(extra) {
    var h = Object.assign({ "Accept": "application/json" }, extra || {});
    var t = token();
    if (t) h["Authorization"] = "Bearer " + t;
    return h;
  }

  // One HTTP call. Returns {data, error, count} the way the old client did.
  function request(method, path, body, opts) {
    opts = opts || {};
    var init = { method: method, headers: headers(opts.headers || {}) };
    if (body !== undefined && body !== null) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    return fetch(BASE + path, init).then(function (res) {
      var count = res.headers.get("X-Total-Count");
      return res.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
        if (!res.ok) {
          return { data: null, error: { message: (data && data.message) || ("Request failed (" + res.status + ")"), status: res.status }, count: null };
        }
        return { data: data, error: null, count: count === null ? null : parseInt(count, 10) };
      });
    }).catch(function (err) {
      return { data: null, error: { message: "Network error: " + err.message }, count: null };
    });
  }

  // Turns the builder chain into query-string filters.
  function Builder(table, method) {
    this.table = table;
    this.method = method || "GET";
    this.params = [];
    this.body = null;
    this.returning = false;
    this.headOnly = false;
    this.wantCount = false;
    this._single = null;   // state; the method is single() below, so the field cannot share its name
  }
  Builder.prototype.add = function (k, v) { this.params.push(encodeURIComponent(k) + "=" + encodeURIComponent(v)); return this; };

  // When a select pulls in a related row ("listings(title)"), the API finds that row through the
  // foreign key, so the key has to be in the select too. The old client added it for us; we do the
  // same here, and the extra column is harmless to the page that did not ask for it.
  var REL_FK = {
    bookings: { listings: "listing_id" },
    trip_items: { listings: "listing_id" },
    reviews: { listings: "listing_id" },
    orders: { trips: "trip_id" },
    listings: { partners: "partner_id" },
    support_messages: { support_tickets: "ticket_id" }
  };
  function withRelationKeys(table, cols) {
    var map = REL_FK[table];
    if (!map || cols.indexOf("(") < 0) return cols;
    Object.keys(map).forEach(function (name) {
      var fk = map[name];
      var re = new RegExp("\\b" + name + "\\s*\\(([^)]*)\\)");
      var m = cols.match(re);
      if (!m) return;
      // The API keys the related rows by their id, so the id has to be in the inner list too.
      var inner = m[1].trim();
      if (inner !== "*" && !/(^|,)\s*id\s*(,|$)/.test(inner)) {
        cols = cols.replace(re, name + "(id," + inner + ")");
      }
      if (!new RegExp("(^|,)\\s*" + fk + "\\s*(,|$)").test(cols)) {
        cols = cols === "*" ? "*," + fk : cols + "," + fk;
      }
    });
    return cols;
  }
  Builder.prototype.select = function (cols, opts) {
    opts = opts || {};
    if (cols) cols = withRelationKeys(this.table, cols);
    if (cols) this.add("select", cols);
    if (opts.count === "exact") this.wantCount = true;
    if (opts.head) this.headOnly = true;
    if (this.method !== "GET") this.returning = true;
    return this;
  };
  Builder.prototype.eq = function (c, v) { return this.add(c, "eq." + v); };
  Builder.prototype.neq = function (c, v) { return this.add(c, "neq." + v); };
  Builder.prototype.gt = function (c, v) { return this.add(c, "gt." + v); };
  Builder.prototype.gte = function (c, v) { return this.add(c, "gte." + v); };
  Builder.prototype.lt = function (c, v) { return this.add(c, "lt." + v); };
  Builder.prototype.lte = function (c, v) { return this.add(c, "lte." + v); };
  Builder.prototype.like = function (c, v) { return this.add(c, "like." + v); };
  Builder.prototype.ilike = function (c, v) { return this.add(c, "ilike." + v); };
  Builder.prototype.is = function (c, v) { return this.add(c, "is." + (v === null ? "null" : v)); };
  Builder.prototype.in = function (c, list) { return this.add(c, "in.(" + (list || []).join(",") + ")"); };
  Builder.prototype.not = function (c, op, v) { return this.add("not." + c, op + "." + (v === null ? "null" : v)); };
  Builder.prototype.or = function (expr) { return this.add("or", "(" + expr + ")"); };
  Builder.prototype.order = function (col, opts) { return this.add("order", col + "." + ((opts && opts.ascending === false) ? "desc" : "asc")); };
  Builder.prototype.limit = function (n) { return this.add("limit", n); };
  Builder.prototype.range = function (from, to) { return this.add("offset", from).add("limit", to - from + 1); };
  Builder.prototype.single = function () { this._single = "one"; return this; };
  Builder.prototype.maybeSingle = function () { this._single = "maybe"; return this; };

  Builder.prototype.insert = function (rows) { this.method = "POST"; this.body = rows; return this; };
  Builder.prototype.update = function (values) { this.method = "PATCH"; this.body = values; return this; };
  Builder.prototype.upsert = function (rows) { this.method = "POST"; this.body = rows; this.params.push("upsert=1"); return this; };
  Builder.prototype.delete = function () { this.method = "DELETE"; return this; };

  Builder.prototype.run = function () {
    var self = this;
    var path = "/db/" + this.table;
    var params = this.params.slice();
    if (this.wantCount) params.push("count=exact");
    if (this.headOnly) params.push("head=1");
    if (this._single) params.push("single=1");
    var qs = params.length ? "?" + params.join("&") : "";

    return request(this.method, path + qs, this.body).then(function (res) {
      if (res.error) return { data: null, error: res.error, count: null };
      var data = res.data;
      // The API answers "{}" when a single-row query finds nothing; treat it as no row,
      // the way the old client did, so callers can test for null.
      if (self._single && data && typeof data === "object" && !Array.isArray(data) && Object.keys(data).length === 0) data = null;
      if (self._single === "one" && data === null) {
        return { data: null, error: { message: "No rows found" }, count: null };
      }
      if (self.method === "POST" && !self.returning) data = null;
      if ((self.method === "PATCH" || self.method === "DELETE") && !self.returning) data = null;
      return { data: data, error: null, count: res.count };
    });
  };
  // Awaiting the builder (or calling .then) runs it, exactly like the old client.
  Builder.prototype.then = function (ok, bad) { return this.run().then(ok, bad); };
  Builder.prototype.catch = function (bad) { return this.run().catch(bad); };

  // ---- auth -----------------------------------------------------------------
  var listeners = [];
  function fire(evt) { listeners.forEach(function (f) { try { f(evt); } catch (e) {} }); }

  var auth = {
    signUp: function (opts) {
      var meta = (opts && opts.options && opts.options.data) || {};
      return request("POST", "/auth/register", Object.assign({}, meta, {
        email: opts.email, password: opts.password,
        captcha_token: (opts.options && opts.options.captchaToken) || null
      })).then(function (res) {
        if (res.error) return { data: { user: null, session: null }, error: res.error };
        var d = res.data;
        // Our API always asks for the emailed code, so there is no session yet.
        return { data: { user: d.user, session: null, needs_verification: true, debug_code: d.debug_code }, error: null };
      });
    },
    verifyOtp: function (o) {
      return request("POST", "/auth/verify-otp", { email: o.email, token: o.token }).then(function (res) {
        if (res.error) return { data: { session: null, user: null }, error: res.error };
        setToken(res.data.token);
        fire("SIGNED_IN");
        return { data: { session: { access_token: res.data.token, user: res.data.user }, user: res.data.user }, error: null };
      });
    },
    resend: function (o) {
      return request("POST", "/auth/resend-otp", { email: o.email }).then(function (res) {
        return { data: {}, error: res.error };
      });
    },
    signInWithPassword: function (o) {
      return request("POST", "/auth/login", {
        email: o.email, password: o.password,
        captcha_token: (o.options && o.options.captchaToken) || null
      }).then(function (res) {
        if (res.error) return { data: { session: null, user: null }, error: res.error };
        setToken(res.data.token);
        fire("SIGNED_IN");
        return { data: { session: { access_token: res.data.token, user: res.data.user }, user: res.data.user }, error: null };
      });
    },
    signOut: function () {
      return request("POST", "/auth/logout", {}).then(function (res) {
        setToken(null);
        fire("SIGNED_OUT");
        return { error: res.error };
      });
    },
    getSession: function () {
      var t = token();
      if (!t) return Promise.resolve({ data: { session: null }, error: null });
      return request("GET", "/auth/me").then(function (res) {
        if (res.error || !res.data || !res.data.user) {
          setToken(null);
          return { data: { session: null }, error: null };
        }
        return { data: { session: { access_token: t, user: res.data.user, profile: res.data.profile } }, error: null };
      });
    },
    getUser: function () {
      var t = token();
      if (!t) return Promise.resolve({ data: { user: null }, error: null });
      return request("GET", "/auth/me").then(function (res) {
        return { data: { user: (res.data && res.data.user) || null, profile: (res.data && res.data.profile) || null }, error: res.error };
      });
    },
    onAuthStateChange: function (cb) {
      listeners.push(cb);
      return { data: { subscription: { unsubscribe: function () { listeners = listeners.filter(function (f) { return f !== cb; }); } } } };
    }
  };

  // ---- storage --------------------------------------------------------------
  function bucket(name) {
    return {
      upload: function (path, body, opts) {
        var type = (opts && opts.contentType) || (body && body.type) || "application/octet-stream";
        return fetch(BASE + "/storage/" + name + "/" + path, { method: "POST", headers: headers({ "Content-Type": type }), body: body })
          .then(function (res) { return res.ok ? { data: { path: path }, error: null } : { data: null, error: { message: "Upload failed (" + res.status + ")" } }; })
          .catch(function (e) { return { data: null, error: { message: e.message } }; });
      },
      getPublicUrl: function (path) {
        return { data: { publicUrl: BASE + "/storage/" + name + "/" + path } };
      },
      createSignedUrl: function (path, seconds) {
        return request("POST", "/storage/sign", { bucket: name, path: path, seconds: seconds || 3600 })
          .then(function (res) {
            if (res.error) return { data: null, error: res.error };
            return { data: { signedUrl: res.data.url }, error: null };
          });
      },
      remove: function (paths) {
        var list = Array.isArray(paths) ? paths : [paths];
        return Promise.all(list.map(function (p) {
          return fetch(BASE + "/storage/" + name + "/" + p, { method: "DELETE", headers: headers() });
        })).then(function () { return { data: list.map(function (p) { return { name: p }; }), error: null }; });
      }
    };
  }

  // ---- realtime -------------------------------------------------------------
  // The old site opened websocket channels. We poll instead: every few seconds we ask for
  // the newest rows of the table the page cares about and report the ones we have not seen.
  function channel(name) {
    var handlers = [];
    var timer = null;
    var seen = {};
    var api = {
      on: function (type, filter, cb) { handlers.push({ filter: filter || {}, cb: cb }); return api; },
      subscribe: function () {
        timer = setInterval(function () {
          handlers.forEach(function (h) {
            var f = h.filter || {};
            var table = f.table;
            if (!table) return;
            var qs = ["select=*", "order=created_at.desc", "limit=20"];
            if (f.filter) qs.push(f.filter);
            request("GET", "/db/" + table + "?" + qs.join("&")).then(function (res) {
              if (res.error || !Array.isArray(res.data)) return;
              res.data.slice().reverse().forEach(function (row) {
                var key = row.id || JSON.stringify(row);
                if (seen[key]) return;
                seen[key] = 1;
                h.cb({ eventType: "INSERT", new: row, table: table });
              });
            });
          });
        }, 5000);
        return api;
      },
      unsubscribe: function () { if (timer) clearInterval(timer); timer = null; return Promise.resolve("ok"); }
    };
    return api;
  }

  window.sb = {
    from: function (table) { return new Builder(table, "GET"); },
    rpc: function (name, params) {
      return request("POST", "/rpc/" + name, params || {}).then(function (res) {
        return { data: res.data, error: res.error };
      });
    },
    auth: auth,
    storage: { from: bucket },
    channel: channel,
    removeChannel: function (c) { return c && c.unsubscribe ? c.unsubscribe() : Promise.resolve("ok"); }
  };
  window.KEMET_API = { base: BASE, token: token, setToken: setToken };
})();
