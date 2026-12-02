const owners = new WeakMap();
const definitions = [
  ["prior_year_grade", "직전년도 평가등급", 3],
  ["safety_cooperation", "안전실 협조", 10],
  ["contractor_award", "도급사 안전포상", 10],
];
const node = (tag, text) => {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  return element;
};
const format = value => value == null ? "—" : new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2 }).format(value);

export function annualBonusTools({ api, session }) {
  let active = true, latest = null, queued = false;
  const roots = new Set(), editors = new Set();
  if (!document.querySelector("style[data-annual-bonus-editor]")) {
    const style = node("style");
    style.dataset.annualBonusEditor = "true";
    style.textContent = `.annual-bonus-edit{display:block;margin:6px 0 0 auto;min-height:36px;padding:5px 9px;font-size:12px}.annual-submission-deadline{font-size:13px;color:#333}.annual-bonus-dialog{box-sizing:border-box;width:560px;max-width:calc(100vw - 24px);max-height:90vh;overflow:auto;padding:20px;border:1px solid #777;border-radius:8px;background:white;color:#222}.annual-bonus-dialog::backdrop{background:rgba(0,0,0,.3)}.annual-bonus-dialog h2{font-size:19px;margin:0 0 12px}.annual-bonus-dialog p{font-size:14px;line-height:1.5}.annual-bonus-dialog label{display:block;margin:14px 0 5px;font-size:14px;font-weight:600}.annual-bonus-dialog input,.annual-bonus-dialog textarea{box-sizing:border-box;width:100%;padding:10px;font:inherit;border:1px solid #999;border-radius:4px}.annual-bonus-dialog input{max-width:160px;min-height:44px}.annual-bonus-dialog textarea{min-height:85px;resize:vertical}.annual-bonus-basis{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:13px;margin:6px 0}.annual-bonus-basis button{min-height:36px}.annual-bonus-buttons{display:flex;gap:10px;justify-content:flex-end;margin-top:16px}.annual-bonus-buttons button{min-height:44px;padding:9px 16px}.annual-bonus-history{font-size:13px;margin-top:16px;line-height:1.5;overflow-wrap:anywhere}.annual-bonus-history li{margin:8px 0}.annual-bonus-notice{white-space:pre-wrap;overflow-wrap:anywhere}.annual-bonus-dialog .annual-bonus-help{font-size:13px;color:#555}@media(max-width:600px){.annual-bonus-dialog{padding:15px}.annual-bonus-dialog input{max-width:none}.annual-bonus-buttons button{flex:1}}`;
    document.head.append(style);
  }
  const schedule = () => {
    if (!active || queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; render(); });
  };
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true });

  function render() {
    if (!active || !latest?.annual) return;
    const annual = latest.annual;
    for (const dialog of document.querySelectorAll("dialog.aggregate-scores-dialog[open]")) {
      if (owners.has(dialog) && owners.get(dialog) !== controller) continue;
      owners.set(dialog, controller); roots.add(dialog);
      if (annual.submission_deadline) {
        let hint = dialog.querySelector(".annual-submission-deadline");
        if (!hint) {
          hint = node("p"); hint.className = "annual-submission-deadline";
          dialog.querySelector(".aggregate-content")?.before(hint);
        }
        const [year, month, day] = annual.submission_deadline.split("-").map(Number);
        const text = `반기평가 자료 제출기한: ${year}년 ${month}월 ${day}일`;
        if (hint.textContent !== text) hint.textContent = text;
      }
      const table = dialog.querySelector(".aggregate-content table");
      if (!table) continue;
      const headers = [...table.querySelectorAll("thead th")].map(th => th.textContent.trim());
      const column = headers.indexOf("연간 가감점");
      if (column < 0 || !annual.can_adjust_bonus) continue;
      const sites = new Map(annual.items.filter(row => row.adjustment_id || row.public_id).map(row => [row.site, row]));
      for (const tr of table.querySelectorAll("tbody tr")) {
        const cells = tr.querySelectorAll("td"), row = sites.get(cells[1]?.textContent.trim());
        if (!row || !cells[column] || cells[column].querySelector(".annual-bonus-edit")) continue;
        const button = node("button", "가점 조정");
        button.type = "button"; button.className = "annual-bonus-edit";
        button.setAttribute("aria-label", row.site + " 가점 조정");
        button.onclick = () => edit(dialog, row, button);
        cells[column].append(button);
      }
    }
  }

  async function edit(root, row, opener) {
    session(); opener.disabled = true;
    const dialog = node("dialog"), title = node("h2", row.site + " · 연간 가점"), notice = node("p", "가점을 불러오고 있습니다.");
    dialog.className = "annual-bonus-dialog"; dialog.setAttribute("aria-label", row.site + " 연간 가점 조정");
    notice.className = "annual-bonus-notice"; notice.setAttribute("role", "status");
    const close = node("button", "닫기"); close.type = "button"; close.onclick = () => dialog.close();
    dialog.append(title, notice, close); document.body.append(dialog); editors.add(dialog);
    dialog.addEventListener("close", () => { editors.delete(dialog); dialog.remove(); if (opener.isConnected) opener.focus(); }, { once: true });
    dialog.showModal();
    const path = "/safety-features/half-year-reviews/annual-bonuses/" + encodeURIComponent(row.adjustment_id || row.public_id) + "?year=" + latest.annual.year;
    try {
      const current = await api(path);
      session(); if (!active || !dialog.open) return;
      notice.textContent = "연간 가점에 반영합니다. 서명된 평가점수는 유지됩니다.";
      close.remove();
      const form = node("form"), fields = new Map();
      let requestKey = crypto.randomUUID(), saving = false;
      let manualCooperation = current.values.safety_cooperation != null;
      let basisRequested = false;
      let originalValues = { ...current.values };
      const effective = new Map(current.adjustments.items.map(item => [item.key, item.value]));
      for (const [key, label, maximum] of definitions) {
        const wrapper = node("div"), caption = node("label", `${label} (최대 ${maximum}점)`), input = node("input");
        input.type = "number"; input.step = ".01"; input.min = "0"; input.max = String(maximum);
        input.id = "annual-bonus-" + key + "-" + crypto.randomUUID(); caption.htmlFor = input.id;
        input.value = (key === "safety_cooperation" ? effective.get(key) : current.values[key]) ?? "";
        input.setAttribute("aria-label", label + " 가점"); wrapper.append(caption, input); fields.set(key, input);
        if (key === "safety_cooperation") {
          const basis = node("div"), help = node("span", "파일럿현장·신평사 안전실사 등 협조 실적을 포함해 조정합니다. 자료 기준 " + format(current.cooperation_basis.value) + "점"), reset = node("button", "자료 기준 적용");
          basis.className = "annual-bonus-basis"; reset.type = "button";
          reset.onclick = () => { manualCooperation = false; basisRequested = true; input.value = current.cooperation_basis.value ?? ""; requestKey = crypto.randomUUID(); };
          const changed = () => { manualCooperation = true; basisRequested = false; };
          input.addEventListener("input", changed);
          input.addEventListener("change", changed);
          basis.append(help, reset); wrapper.append(basis);
        }
        form.append(wrapper);
      }
      const reasonLabel = node("label", "조정 사유"), reason = node("textarea");
      reason.id = "annual-bonus-reason-" + crypto.randomUUID(); reasonLabel.htmlFor = reason.id;
      reason.required = true; reason.setAttribute("aria-label", "조정 사유");
      const actions = node("div"), save = node("button", "가점 저장");
      actions.className = "annual-bonus-buttons"; save.type = "submit"; actions.append(close, save);
      form.append(reasonLabel, reason, actions); dialog.append(form);
      if (current.history.length) {
        const history = node("details"), summary = node("summary", `변경 이력 (${current.history.length}건)`), list = node("ul");
        history.className = "annual-bonus-history";
        for (const entry of [...current.history].reverse()) {
          const day = new Date(entry.at).toLocaleString("ko-KR"), delta = entry.after_net - entry.before_net;
          list.append(node("li", `${day} · ${entry.by} · ${entry.reason} (${delta >= 0 ? "+" : ""}${format(delta)}점)`));
        }
        history.append(summary, list); dialog.append(history);
      }
      form.onsubmit = async event => {
        event.preventDefault();
        if (saving || !form.reportValidity()) return;
        if (!reason.value.trim()) { reason.focus(); return; }
        const values = {};
        for (const [key, input] of fields) values[key] = input.value === "" ? null : Number(input.value);
        // Some numeric controls commit with change rather than input. Compare the
        // visible value as well, so an entered cooperation score is never lost.
        if (!manualCooperation && (basisRequested || values.safety_cooperation === (effective.get("safety_cooperation") ?? null))) values.safety_cooperation = null;
        saving = true; save.disabled = true; notice.textContent = "가점을 저장하고 있습니다.";
        try {
          session();
          const send = () => api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request_key: requestKey, version: current.version, values, reason: reason.value.trim() }) });
          let saved;
          try { saved = await send(); }
          catch (conflict) {
            if (!(conflict.status === 409 || conflict.statusCode === 409 || /가점이 변경되었습니다/.test(conflict.message || ""))) throw conflict;
            const fresh = await api(path);
            const overlapping = definitions.some(([key]) => fresh.values[key] !== originalValues[key] && fresh.values[key] !== values[key]);
            if (overlapping) throw conflict;
            current.version = fresh.version; originalValues = { ...fresh.values }; requestKey = crypto.randomUUID();
            saved = await send();
          }
          if (!definitions.every(([key]) => saved.values[key] === values[key])) throw new Error("저장된 가점이 입력값과 다릅니다. 입력한 내용은 보관되어 있습니다.");
          const confirmed = await api(path);
          if (!definitions.every(([key]) => confirmed.values[key] === values[key])) throw new Error("저장 후 가점이 변경되었습니다. 입력한 내용은 보관되어 있습니다.");
          if (!active) return;
          dialog.close();
          [...root.querySelectorAll(".aggregate-tools button")].find(button => button.textContent.trim() === "새로고침")?.click();
        } catch (error) {
          if (dialog.open) {
            notice.textContent = error.message || "가점을 저장하지 못했습니다. 입력한 내용은 그대로 있습니다.";
            if (!form.querySelector(".annual-bonus-reload")) {
              const reload = node("button", "최신 점수 확인"); reload.type = "button"; reload.className = "annual-bonus-reload";
              reload.onclick = async () => {
                reload.disabled = true;
                try {
                  session(); const fresh = await api(path); if (!active || !dialog.open) return;
                  current.version = fresh.version; originalValues = { ...fresh.values }; requestKey = crypto.randomUUID();
                  notice.textContent = `현재 연간 가감점은 ${format(fresh.adjustments.net)}점입니다. 입력한 내용은 그대로 있습니다. 확인 후 가점 저장을 눌러 주세요.`;
                  reload.remove();
                } catch (failure) { notice.textContent = failure.message || "최신 점수를 확인하지 못했습니다."; reload.disabled = false; }
              };
              actions.prepend(reload);
            }
          }
          // Keep the same request key after an uncertain network response.
          // Changing any entered value creates a new, explicit intent.
        } finally {
          saving = false; save.disabled = false;
        }
      };
      form.addEventListener("input", () => { if (!saving) requestKey = crypto.randomUUID(); });
    } catch (error) {
      if (dialog.open) notice.textContent = error.message || "가점을 불러오지 못했습니다.";
    } finally {
      opener.disabled = false;
    }
  }

  const controller = {
    api: async (path, ...arguments_) => {
      const result = await api(path, ...arguments_);
      if (active && typeof path === "string" && path.includes("/half-year-reviews/aggregate-scores")) {
        latest = result; schedule();
      }
      return result;
    },
    dispose() {
      active = false; observer.disconnect();
      for (const editor of editors) editor.close();
      for (const root of roots) {
        root.querySelectorAll(".annual-bonus-edit,.annual-submission-deadline").forEach(element => element.remove());
        owners.delete(root);
      }
      roots.clear();
    },
  };
  return controller;
}
