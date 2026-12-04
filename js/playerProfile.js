export const DEFAULT_PLAYER_NAME = "Дядя Ваня";
export const DEFAULT_PLAYER_AVATAR = "👨‍🌾";
export const PLAYER_AVATARS = Object.freeze(["👨‍🌾", "👩‍🌾", "🧑‍🌾", "🧔", "👵"]);

export function normalizePlayerProfile(name, avatar) {
  const normalizedName = String(name ?? "").trim().slice(0, 24) || DEFAULT_PLAYER_NAME;
  const normalizedAvatar = PLAYER_AVATARS.includes(avatar) ? avatar : DEFAULT_PLAYER_AVATAR;
  return { name: normalizedName, avatar: normalizedAvatar };
}

export function initPlayerProfile(state, {
  documentRef = globalThis.document,
  windowRef = documentRef?.defaultView ?? globalThis,
  render = () => {},
  save = () => {},
  notify = () => {}
} = {}) {
  const query = selector => documentRef?.querySelector?.(selector) ?? null;
  const dialog = query("#playerProfileDialog");
  const form = query("#playerProfileForm");
  const editButton = query("#editPlayerProfile");
  const cancelButton = query("#cancelPlayerProfile");
  const nameInput = query("#playerNameInput");
  const listeners = [];

  const listen = (target, type, handler) => {
    if (!target?.addEventListener) return;
    target.addEventListener(type, handler);
    listeners.push(() => target.removeEventListener?.(type, handler));
  };

  const getAvatarInputs = () => [...(documentRef?.querySelectorAll?.('input[name="playerAvatar"]') ?? [])];

  const open = () => {
    const profile = normalizePlayerProfile(state.playerName, state.playerAvatar);
    if (nameInput) nameInput.value = profile.name;
    for (const input of getAvatarInputs()) input.checked = input.value === profile.avatar;
    if (typeof dialog?.showModal === "function") dialog.showModal();
    else if (dialog) dialog.hidden = false;
  };

  const close = () => {
    if (typeof dialog?.close === "function") dialog.close();
    else if (dialog) dialog.hidden = true;
  };

  listen(editButton, "click", open);
  listen(cancelButton, "click", close);
  listen(form, "submit", event => {
    event.preventDefault?.();
    const nextName = String(nameInput?.value ?? "").trim().slice(0, 24);
    if (!nextName) {
      notify("Имя не должно быть пустым.");
      nameInput?.focus?.();
      return;
    }
    const selected = getAvatarInputs().find(input => input.checked && PLAYER_AVATARS.includes(input.value));
    const profile = normalizePlayerProfile(nextName, selected?.value ?? state.playerAvatar);
    state.playerName = profile.name;
    state.playerAvatar = profile.avatar;
    render();
    close();
    save();
    notify("Профиль обновлён.");
  });

  let destroyed = false;
  const cleanup = () => {
    if (destroyed) return;
    destroyed = true;
    for (const remove of listeners.splice(0)) remove();
    windowRef?.removeEventListener?.("pagehide", cleanup);
  };
  windowRef?.addEventListener?.("pagehide", cleanup, { once: true });
  return cleanup;
}
