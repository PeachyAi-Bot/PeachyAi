(() => {
  const apiBase = (window.PEACHY_API_URL || "").replace(/\/$/, "");
  const el = (id) => document.getElementById(id);
  const state = { guilds: [], guildId: null, token: null, availableEmojis: [] };

  const personalityPresets = {
    balanced: {
      style: "casual",
      personality: {
        humor: true, dark_humor: false, sarcasm: false, profanity: false,
        controversial_topics: false, sensitive_topics: false,
        political_discussion: false, religious_discussion: false,
        sexual_discussion: false, mature_discussion: false,
        avoid_unnecessary_refusals: true, avoid_moralizing: true,
        stay_relevant: true, keep_responses_natural: true,
      },
    },
    playful: {
      style: "playful",
      personality: {
        humor: true, dark_humor: false, sarcasm: true, profanity: false,
        controversial_topics: false, sensitive_topics: false,
        political_discussion: false, religious_discussion: false,
        sexual_discussion: false, mature_discussion: false,
        avoid_unnecessary_refusals: true, avoid_moralizing: true,
        stay_relevant: true, keep_responses_natural: true,
      },
    },
    calm: {
      style: "calm",
      personality: {
        humor: false, dark_humor: false, sarcasm: false, profanity: false,
        controversial_topics: false, sensitive_topics: false,
        political_discussion: false, religious_discussion: false,
        sexual_discussion: false, mature_discussion: false,
        avoid_unnecessary_refusals: true, avoid_moralizing: true,
        stay_relevant: true, keep_responses_natural: true,
      },
    },
  };

  function notice(message, error = false) {
    const box = el("dashboard-panel").classList.contains("hidden") ? el("welcome-notice") : el("notice");
    box.textContent = message;
    box.classList.toggle("error", error);
    box.classList.remove("hidden");
  }

  async function api(path, options = {}) {
    const response = await fetch(`${apiBase}${path}`, {
      ...options,
      credentials: "omit",
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
        ...(options.headers || {}),
      },
    });
    if (!response.ok) {
      if (response.status === 403) {
        throw new Error("Fuck off, were full!");
      }
      const message = await response.text();
      throw new Error(message || `Request failed (${response.status})`);
    }
    return response.status === 204 ? null : response.json();
  }

  function showWelcome() {
    document.documentElement.classList.remove("auth-pending");
    el("loading").classList.add("hidden");
    el("dashboard-panel").classList.add("hidden");
    el("welcome-panel").classList.remove("hidden");
  }

  function showDashboard() {
    document.documentElement.classList.remove("auth-pending");
    el("loading").classList.add("hidden");
    el("welcome-panel").classList.add("hidden");
    el("dashboard-panel").classList.remove("hidden");
  }

  function personalityInputs() {
    return [...document.querySelectorAll("[data-personality]")];
  }

  function renderEmojiAllowlist(settings) {
    const container = el("custom-emoji-list");
    state.availableEmojis = Array.isArray(settings.available_emojis)
      ? settings.available_emojis.filter((emoji) => emoji && /^\d+$/.test(String(emoji.id)) && typeof emoji.name === "string")
      : [];
    container.replaceChildren();
    if (state.availableEmojis.length === 0) {
      const empty = document.createElement("small");
      empty.className = "emoji-empty";
      empty.textContent = settings.emoji_catalog_error
        ? "Could not load this server’s emojis from Discord. Try reloading the settings."
        : "No custom emojis found for this server.";
      container.append(empty);
      return;
    }

    const selected = settings.allowed_emojis === null || !Array.isArray(settings.allowed_emojis)
      ? new Set(state.availableEmojis.map((emoji) => String(emoji.id)))
      : new Set(settings.allowed_emojis.map(String));
    for (const emoji of state.availableEmojis) {
      const label = document.createElement("label");
      label.className = "emoji-allow-option";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = String(emoji.id);
      checkbox.checked = selected.has(String(emoji.id));
      checkbox.disabled = !el("use-emojis").checked;
      checkbox.dataset.serverEmoji = "true";
      const image = document.createElement("img");
      image.alt = `:${emoji.name}:`;
      image.loading = "lazy";
      image.src = `https://cdn.discordapp.com/emojis/${encodeURIComponent(emoji.id)}.${emoji.animated ? "gif" : "png"}?size=32&quality=lossless`;
      image.addEventListener("error", () => image.remove());
      const name = document.createElement("code");
      name.textContent = `:${emoji.name}:`;
      label.append(checkbox, image, name);
      container.append(label);
    }
  }

  function setPersonalityPreset(name) {
    const preset = personalityPresets[name];
    if (!preset) return;
    el("style").value = preset.style;
    for (const input of personalityInputs()) {
      input.checked = Boolean(preset.personality[input.dataset.personality]);
    }
    el("personality-preset").value = name;
  }

  function identifyPersonalityPreset(settings) {
    for (const [name, preset] of Object.entries(personalityPresets)) {
      const sameStyle = settings.style === preset.style;
      const samePersonality = Object.entries(preset.personality).every(
        ([key, value]) => Boolean(settings.personality[key]) === value,
      );
      if (sameStyle && samePersonality) return name;
    }
    return "custom";
  }

  function markPersonalityCustom() {
    el("personality-preset").value = "custom";
  }

  function applySettings(settings) {
    el("automatic-replies").checked = settings.automatic_replies;
    el("response-interval").value = settings.response_interval;
    el("message-threshold").value = String(settings.message_threshold);
    el("reply-chance").value = String(settings.reply_chance);
    el("response-length").value = settings.response_length;
    el("style").value = settings.style;
    el("personality-preset").value = identifyPersonalityPreset(settings);
    el("use-emojis").checked = settings.use_emojis !== false;
    el("use-markdown").checked = settings.use_markdown !== false;
    personalityInputs().forEach((input) => {
      input.checked = Boolean(settings.personality[input.dataset.personality]);
    });
    renderEmojiAllowlist(settings);
  }

  async function loadGuildSettings() {
    state.guildId = el("guild-select").value;
    if (!state.guildId) return;
    try {
      const settings = await api(`/api/guilds/${state.guildId}/settings`);
      applySettings(settings);
      el("notice").classList.add("hidden");
    } catch (error) {
      notice(error.message, true);
    }
  }

  function readSettings() {
    const personality = {};
    document.querySelectorAll("[data-personality]").forEach((input) => {
      personality[input.dataset.personality] = input.checked;
    });
    return {
      automatic_replies: el("automatic-replies").checked,
      response_interval: Number(el("response-interval").value),
      message_threshold: Number(el("message-threshold").value),
      reply_chance: Number(el("reply-chance").value),
      style: el("style").value,
      use_emojis: el("use-emojis").checked,
      allowed_emojis: [...document.querySelectorAll("[data-server-emoji]")]
        .filter((input) => input.checked).map((input) => input.value),
      emoji_allowlist_initialized: true,
      use_markdown: el("use-markdown").checked,
      response_length: el("response-length").value,
      personality,
    };
  }

  function numericInputsValid() {
    const fields = [
      ["response-interval", 5, 1440],
      ["message-threshold", 10, 1000],
      ["reply-chance", 0, 100],
    ];
    for (const [id, minimum, maximum] of fields) {
      const field = el(id);
      const raw = field.value;
      if (!/^[0-9]+$/.test(raw) || Number(raw) < minimum || Number(raw) > maximum) {
        field.setCustomValidity(`Enter a whole number from ${minimum} to ${maximum}.`);
        field.reportValidity();
        field.setCustomValidity("");
        return false;
      }
    }
    return true;
  }

  async function start() {
    if (!apiBase || apiBase.includes("YOUR-BOT-API-HOST")) {
      showWelcome();
      el("login-button").classList.add("disabled");
      el("login-button").setAttribute("aria-disabled", "true");
      el("login-button").removeAttribute("href");
      notice("Set the public HTTPS API URL in config.js before connecting this page.", true);
      return;
    }
    el("login-button").href = `${apiBase}/auth/discord`;
    el("welcome-notice").classList.add("hidden");
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const ticket = fragment.get("ticket");
    if (ticket) {
      el("welcome-panel").classList.add("hidden");
      el("loading").textContent = "Signing in and loading dashboard…";
      el("loading").classList.remove("hidden");
      window.history.replaceState({}, "", window.location.pathname + window.location.search);
      try {
        const response = await fetch(`${apiBase}/auth/exchange`, {
          method: "POST",
          credentials: "omit",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ticket }),
        });
        if (!response.ok) throw new Error("Sign-in expired. Please continue with Discord again.");
        state.token = (await response.json()).token;
      } catch (error) {
        showWelcome();
        notice(error.message, true);
        return;
      }
    }
    if (!state.token) {
      showWelcome();
      return;
    }
    try {
      const user = await api("/api/me");
      el("account-name").textContent = user.username;
      el("logout-button").classList.remove("hidden");
      const guilds = user.guilds;
      if (!Array.isArray(guilds)) throw new Error("Could not load your manageable servers.");
      state.guilds = guilds;
      el("guild-select").replaceChildren(...guilds.map((guild) => {
        const option = document.createElement("option");
        option.value = guild.id;
        option.textContent = guild.name;
        return option;
      }));
      if (guilds.length === 0) {
        showDashboard();
        notice("No manageable servers found where PeachyAI is installed.", true);
        el("settings-form").classList.add("hidden");
        return;
      }
      state.guildId = String(guilds[0].id);
      const settings = await api(`/api/guilds/${state.guildId}/settings`);
      applySettings(settings);
      showDashboard();
    } catch (error) {
      if (String(error.message).includes("Unauthorized") || String(error.message).includes("Sign in")) {
        state.token = null;
        showWelcome();
      } else {
        showWelcome();
        notice(error.message, true);
      }
    }
  }

  el("guild-select").addEventListener("change", loadGuildSettings);
  el("personality-preset").addEventListener("change", (event) => {
    if (event.target.value !== "custom") setPersonalityPreset(event.target.value);
  });
  el("style").addEventListener("change", markPersonalityCustom);
  document.querySelectorAll("[data-personality]").forEach((input) => {
    input.addEventListener("change", markPersonalityCustom);
  });
  el("use-emojis").addEventListener("change", () => {
    document.querySelectorAll("[data-server-emoji]").forEach((input) => {
      input.disabled = !el("use-emojis").checked;
    });
  });
  el("settings-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!numericInputsValid()) return;
    const button = el("save-button");
    button.disabled = true;
    try {
      await api(`/api/guilds/${state.guildId}/settings`, { method: "PUT", body: JSON.stringify(readSettings()) });
      notice("Settings saved for this server.");
    } catch (error) {
      notice(error.message, true);
    } finally {
      button.disabled = false;
    }
  });
  el("reset-button").addEventListener("click", async () => {
    if (!state.guildId || !window.confirm("Reset all PeachyAI profile overrides for this server to the bot defaults?")) return;
    try {
      await api(`/api/guilds/${state.guildId}/settings`, { method: "DELETE" });
      await loadGuildSettings();
      notice("Server overrides reset to the bot defaults.");
    } catch (error) {
      notice(error.message, true);
    }
  });
  el("logout-button").addEventListener("click", async () => {
    try { await api("/api/logout", { method: "POST" }); } catch (_) { /* return to signed-out view */ }
    state.token = null;
    showWelcome();
    el("account-name").textContent = "";
    el("logout-button").classList.add("hidden");
  });
  if (new URLSearchParams(window.location.search).has("signed_in")) {
    window.history.replaceState({}, "", window.location.pathname);
  }
  start();
})();
