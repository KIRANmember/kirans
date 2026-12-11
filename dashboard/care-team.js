/* MemoryMate Care Team — patient-linked medication management.
   Patient approval and Supabase RLS remain the authority for every action. */
(() => {
  const host = document.getElementById("care-access-content");
  const description = document.getElementById("care-access-description");
  if (!host || !description || !window.supabase || !window.PILLMATE_SUPABASE_URL) return;

  const sb = window.supabase.createClient(window.PILLMATE_SUPABASE_URL, window.PILLMATE_SUPABASE_ANON_KEY);
  let sessionUser = null;
  let accountRole = "patient";
  let activePatient = null;

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const button = (label, handler, className = "secondary") => {
    const b = el("button", className, label);
    b.type = "button";
    b.addEventListener("click", handler);
    return b;
  };
  const field = (labelText, name, type, value, required = true) => {
    const wrap = el("label", "pill-meta", labelText);
    const input = el("input");
    input.name = name;
    input.type = type;
    input.required = required;
    if (value !== undefined && value !== null) input.value = value;
    if (type === "number") { input.min = "0"; input.step = "any"; }
    input.style.cssText = "display:block;width:100%;margin-top:6px";
    wrap.append(input);
    return { wrap, input };
  };
  const note = (parent, text, kind = "") => {
    const p = el("p", "pill-meta" + (kind ? " " + kind : ""), text);
    p.setAttribute("role", "status");
    parent.append(p);
    return p;
  };
  const card = title => {
    const c = el("article", "med-card");
    c.append(el("h3", "", title));
    return c;
  };
  const say = text => {
    host.replaceChildren();
    note(host, text);
  };
  const rpc = async (name, args) => {
    const { data, error } = await sb.rpc(name, args || {});
    if (error) throw error;
    return data;
  };
  const safeTimeList = value => String(value || "").split(",").map(x => {
    const time = x.trim();
    const match = time.match(/^(\d{1,2}):([0-5]\d)$/);
    return match && Number(match[1]) <= 23 ? String(Number(match[1])).padStart(2, "0") + ":" + match[2] : time;
  }).filter(Boolean);

  async function load() {
    host.replaceChildren();
    const profile = await rpc("ensure_my_memorymate_profile");
    accountRole = profile.account_role || "patient";
    if (accountRole === "patient") await renderPatientHome();
    else await renderCareProfessionalHome();
  }

  async function renderPatientHome() {
    host.replaceChildren();
    description.textContent = "You are in control. Invite a doctor or caregiver, choose exactly what they can do, and revoke access whenever you wish.";

    const invite = card("Invite someone to your care team");
    invite.append(el("p", "pill-meta", "Create a one-time invitation code for a doctor or caregiver. They enter it from their own MemoryMate account; access stays locked until you approve."));
    const roleLabel = el("label", "pill-meta", "Invite as");
    const roleSelect = el("select");
    roleSelect.innerHTML = '<option value="doctor">Doctor</option><option value="caregiver">Caregiver</option>';
    roleSelect.style.cssText = "display:block;width:100%;margin-top:6px";
    roleLabel.append(roleSelect);
    const codeArea = el("div");
    const generate = button("Create invitation code", async () => {
      generate.disabled = true;
      try {
        const code = await rpc("create_care_invitation", { p_invited_role: roleSelect.value });
        codeArea.replaceChildren();
        const box = el("div", "pill-meta", "Share this code with your " + roleSelect.value + ". It expires in 7 days and can only be used once.");
        const codeText = el("code", "care-invite-code", code);
        codeText.style.cssText = "display:block;overflow-wrap:anywhere;padding:12px;background:#f4edf8;border-radius:10px;margin:8px 0;color:#432b59";
        box.append(codeText);
        box.append(button("Copy invitation code", async () => {
          try { await navigator.clipboard.writeText(code); note(box, "Code copied."); }
          catch (_) { note(box, "Select and copy the code above."); }
        }));
        codeArea.append(box);
      } catch (error) { note(codeArea, error.message, "error"); }
      finally { generate.disabled = false; }
    });
    invite.append(roleLabel, generate, codeArea);
    host.append(invite);

    const { data: links, error } = await sb.from("care_access_links")
      .select("id,status,requested_role,requester_name,can_view_medications,can_view_dose_history,can_record_doses,can_manage_medications,requested_at")
      .eq("patient_id", sessionUser.id).order("requested_at", { ascending: false });
    if (error) { note(host, error.message, "error"); return; }
    if (!links.length) { note(host, "No care-team connections yet. Your invitations and requests will appear here."); return; }

    links.forEach(link => {
      const item = card((link.requester_name || "MemoryMate member") + " · " + link.requested_role);
      item.append(el("p", "pill-meta", "Status: " + link.status));
      if (link.status === "pending") {
        item.append(el("p", "pill-meta", link.requested_role === "doctor" ? "A doctor can manage medicines only if you approve this permission. It is pre-selected for convenience; you can switch it off before approving." : "Choose exactly what this caregiver may access after you approve."));
        const view = permissionToggle("View medication list", true);
        const history = permissionToggle("View dose history", true);
        const manage = permissionToggle(link.requested_role === "doctor" ? "Allow doctor to add, edit and discontinue medicines" : "Allow caregiver to add, edit and discontinue medicines", link.requested_role === "doctor");
        const record = permissionToggle("Record doses as taken or missed", link.requested_role === "caregiver");
        item.append(view.wrap, history.wrap, manage.wrap);
        if (link.requested_role === "caregiver") item.append(record.wrap);
        item.append(button("Approve selected permissions", async e => {
          e.disabled = true;
          try {
            await rpc("respond_to_care_access_request", {
              p_link_id: link.id, p_approve: true,
              p_can_view_medications: view.input.checked,
              p_can_view_dose_history: history.input.checked,
              p_can_record_doses: link.requested_role === "caregiver" && record.input.checked,
              p_can_manage_medications: manage.input.checked && view.input.checked
            });
            await load();
          } catch (error) { alert(error.message); e.disabled = false; }
        }));
        item.append(button("Decline request", async e => {
          e.disabled = true;
          try { await rpc("respond_to_care_access_request", { p_link_id: link.id, p_approve: false }); await load(); }
          catch (error) { alert(error.message); e.disabled = false; }
        }));
      } else if (link.status === "active") {
        item.append(el("p", "pill-meta",
          "Medication viewing: " + (link.can_view_medications ? "Yes" : "No") +
          " · Dose history: " + (link.can_view_dose_history ? "Yes" : "No") +
          " · Medication management: " + (link.can_manage_medications ? "Yes" : "No") +
          (link.requested_role === "caregiver" ? " · Dose recording: " + (link.can_record_doses ? "Yes" : "No") : "")
        ));
        const editor = el("div", "care-permission-editor");
        editor.hidden = true;
        editor.style.cssText = "margin-top:14px;padding:16px;border:1px solid #e7ddec;border-radius:14px;background:#fcf9fd";
        const viewPermission = permissionToggle("View medication list", link.can_view_medications);
        const historyPermission = permissionToggle("View dose history", link.can_view_dose_history);
        const managePermission = permissionToggle("Add, edit and discontinue medicines", link.can_manage_medications);
        editor.append(el("p", "pill-meta", "Update this person's access at any time. Medication management requires medication-list access."));
        editor.append(viewPermission.wrap, historyPermission.wrap, managePermission.wrap);
        let recordPermission = null;
        if (link.requested_role === "caregiver") {
          recordPermission = permissionToggle("Record doses", link.can_record_doses);
          editor.append(recordPermission.wrap);
        }
        editor.append(button("Save permission changes", async e => {
          e.disabled = true;
          try {
            await rpc("update_care_access_permissions", {
              p_link_id: link.id,
              p_can_view_medications: viewPermission.input.checked,
              p_can_view_dose_history: historyPermission.input.checked,
              p_can_record_doses: !!(recordPermission && recordPermission.input.checked),
              p_can_manage_medications: managePermission.input.checked
            });
            await load();
          } catch (error) { alert(error.message); e.disabled = false; }
        }, "submit"));
        const change = button("Change permissions", () => {
          editor.hidden = !editor.hidden;
          change.textContent = editor.hidden ? "Change permissions" : "Cancel changes";
          if (!editor.hidden) editor.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
        item.append(change, editor);
        item.append(button("Revoke access", async e => {
          if (!confirm("Revoke this person's access to your MemoryMate information?")) return;
          e.disabled = true;
          try { await rpc("revoke_patient_care_access", { p_link_id: link.id }); await load(); }
          catch (error) { alert(error.message); e.disabled = false; }
        }));
      }
      host.append(item);
    });
  }

  function permissionToggle(labelText, checked) {
    const wrap = el("label", "pill-meta");
    wrap.style.cssText = "display:flex;align-items:center;gap:9px;margin:8px 0";
    const input = el("input");
    input.type = "checkbox";
    input.checked = checked;
    wrap.append(input, document.createTextNode(labelText));
    return { wrap, input };
  }

  async function renderCareProfessionalHome() {
    host.replaceChildren();
    description.textContent = "Your linked patients appear here. Open a patient to review their medicines and make changes only when they have granted medication-management permission.";

    const connect = card("Add a patient");
    connect.append(el("p", "pill-meta", "Enter an invitation code shared by the patient. You can also request a connection using the patient's MemoryMate email address."));
    const codeForm = el("form", "care-connect-form");
    const code = field("Patient invitation code", "code", "text", "");
    code.input.autocomplete = "off";
    code.input.placeholder = "Paste invitation code";
    const redeem = el("button", "secondary", "Connect using code");
    redeem.type = "submit";
    codeForm.append(code.wrap, redeem);
    const result = note(codeForm, "");
    codeForm.addEventListener("submit", async event => {
      event.preventDefault(); redeem.disabled = true;
      try {
        await rpc("redeem_care_invitation", { p_code: code.input.value.trim() });
        result.textContent = "Request sent. The patient must approve it before you can view or manage anything.";
        codeForm.reset();
        await renderCareProfessionalHome();
      } catch (error) { result.textContent = error.message; }
      finally { redeem.disabled = false; }
    });
    const emailForm = el("form", "care-connect-form");
    const email = field("Patient's MemoryMate email", "email", "email", "");
    email.input.placeholder = "patient@example.com";
    const send = el("button", "secondary", "Send access request");
    send.type = "submit";
    const emailResult = note(emailForm, "");
    emailForm.append(email.wrap, send);
    emailForm.addEventListener("submit", async event => {
      event.preventDefault(); send.disabled = true;
      try {
        await rpc("request_patient_care_access", { p_patient_email: email.input.value.trim() });
        emailResult.textContent = "Request submitted. The patient must approve it before access is granted.";
        emailForm.reset();
        await renderCareProfessionalHome();
      } catch (error) { emailResult.textContent = error.message; }
      finally { send.disabled = false; }
    });
    connect.append(codeForm, emailForm);
    host.append(connect);

    const { data: pending, error: linkError } = await sb.from("care_access_links")
      .select("id,status,requested_role,requester_name,can_view_medications,can_manage_medications")
      .eq("access_user_id", sessionUser.id).order("updated_at", { ascending: false });
    if (linkError) { note(host, linkError.message, "error"); return; }
    const waiting = (pending || []).filter(x => x.status === "pending");
    if (waiting.length) {
      const pendingCard = card("Awaiting patient approval");
      waiting.forEach(link => pendingCard.append(el("p", "pill-meta", "Connection request · " + link.requested_role + " · Pending")));
      host.append(pendingCard);
    }

    let patients;
    try { patients = await rpc("list_my_care_patients"); }
    catch (error) { note(host, "Could not load your approved patients: " + error.message, "error"); return; }
    const list = card("My patients");
    if (!patients.length) {
      list.append(el("p", "pill-meta", "No approved patients yet. Once a patient approves your request, they will appear here."));
    } else {
      patients.forEach(patient => {
        const row = el("div", "med-card");
        row.append(el("h3", "", patient.patient_name));
        row.append(el("p", "pill-meta", "Medication access: " + (patient.can_manage_medications ? "Can manage medicines" : "View only")));
        row.append(button("Open patient", () => openPatient(patient)));
        list.append(row);
      });
    }
    host.append(list);
  }

  async function openPatient(patient) {
    activePatient = patient;
    host.replaceChildren();
    const top = card(patient.patient_name);
    top.append(el("p", "pill-meta", "Patient workspace · " + (patient.can_manage_medications ? "You can add, edit and discontinue medicines." : "Read-only access. The patient has not enabled medication management for this account.")));
    top.append(button("← Back to my patients", () => { activePatient = null; renderCareProfessionalHome(); }));
    host.append(top);

    const { data: meds, error } = await sb.from("medications").select("*")
      .eq("user_id", patient.patient_id).eq("active", true).order("created_at", { ascending: false });
    if (error) { note(host, "Could not load this patient's medicines: " + error.message, "error"); return; }
    const medPanel = card("Medication list");
    if (!meds.length) medPanel.append(el("p", "pill-meta", "No active medicines have been added yet."));
    meds.forEach(med => medPanel.append(renderMedication(med, patient)));
    host.append(medPanel);
    if (patient.can_manage_medications) host.append(renderMedicationForm(patient));
    else note(host, "To make medication changes, ask the patient to open Care Team Access and enable “Add, edit and discontinue medicines” for your account.");
    if (patient.can_view_dose_history) await renderDoseHistory(patient, meds);
  }

  function renderMedication(med, patient) {
    const item = el("article", "med-card");
    item.append(el("h3", "", med.medicine_name));
    item.append(el("p", "pill-meta", "Pack: " + med.total_pills + " · Remaining: " + med.pills_remaining + " · Daily dose: " + med.daily_dose));
    item.append(el("p", "pill-meta", "Reminders: " + ((med.reminder_times || []).join(", ") || "Not set")));
    if (patient.can_manage_medications) {
      item.append(button("Edit medicine", () => openEditMedication(patient, med)));
      item.append(button("Discontinue", async b => {
        if (!confirm("Discontinue " + med.medicine_name + "? It will be removed from the active medication list, but its history will remain.")) return;
        b.disabled = true;
        const { error } = await sb.from("medications").update({ active: false }).eq("id", med.id).eq("user_id", patient.patient_id);
        if (error) { alert(error.message); b.disabled = false; return; }
        await openPatient(patient);
      }));
    }
    return item;
  }

  function renderMedicationForm(patient, existing) {
    const formCard = card(existing ? "Edit medication" : "Add a medication");
    const form = el("form", "care-med-form");
    const values = existing || {};
    const med = field("Medicine name", "medicine_name", "text", values.medicine_name || "");
    const total = field("Total pills in pack", "total_pills", "number", values.total_pills ?? "");
    const remaining = field("Pills remaining", "pills_remaining", "number", values.pills_remaining ?? "");
    const dose = field("Pills per day", "daily_dose", "number", values.daily_dose ?? "");
    const times = field("Reminder times (24-hour, comma separated)", "reminder_times", "text", (values.reminder_times || []).join(", "));
    form.append(med.wrap, total.wrap, remaining.wrap, dose.wrap, times.wrap);
    const save = el("button", "submit", existing ? "Save medication changes" : "Add medication");
    save.type = "submit";
    const status = note(form, "");
    form.append(save, status);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const t = Number(total.input.value), r = Number(remaining.input.value), d = Number(dose.input.value);
      const reminderTimes = safeTimeList(times.input.value);
      if (!med.input.value.trim() || !Number.isInteger(t) || t < 1 || !Number.isInteger(r) || r < 0 || r > t || !Number.isFinite(d) || d <= 0 ||
          reminderTimes.length === 0 || reminderTimes.some(x => !/^([01]\d|2[0-3]):[0-5]\d$/.test(x))) {
        status.textContent = "Check the medicine name, pill counts, daily dose and reminder times. Use a time such as 09:00 or 9:00.";
        status.classList.add("alert");
        return;
      }
      save.disabled = true;
      status.classList.remove("alert");
      status.textContent = "Saving medication…";
      const payload = { user_id: patient.patient_id, medicine_name: med.input.value.trim(), total_pills: t,
        pills_remaining: r, daily_dose: d, reminder_times: reminderTimes };
      try {
        const response = existing
          ? await sb.from("medications").update(payload).eq("id", existing.id).eq("user_id", patient.patient_id).select("id").single()
          : await sb.from("medications").insert(payload).select("id").single();
        if (response.error) throw response.error;
        if (!response.data || !response.data.id) throw new Error("The database did not confirm that the medication was saved. Please refresh and check the medication list.");
        status.textContent = existing ? "Medication updated successfully." : "Medication added successfully.";
        await openPatient(patient);
      } catch (error) {
        status.textContent = "Could not save medication: " + (error.message || "Unknown error");
        status.classList.add("alert");
        save.disabled = false;
      }
    });
    formCard.append(form);
    return formCard;
  }

  function openEditMedication(patient, med) {
    const panel = renderMedicationForm(patient, med);
    host.append(panel);
    panel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function renderDoseHistory(patient, meds) {
    const panel = card("Recent dose history");
    const { data, error } = await sb.from("medication_dose_logs").select("medication_id,scheduled_at,status,confirmed_at")
      .eq("user_id", patient.patient_id).order("scheduled_at", { ascending: false }).limit(30);
    if (error) { panel.append(el("p", "pill-meta", "Dose history could not be loaded: " + error.message)); }
    else if (!data.length) panel.append(el("p", "pill-meta", "No dose history has been recorded yet."));
    else {
      const names = new Map(meds.map(m => [m.id, m.medicine_name]));
      data.forEach(log => panel.append(el("p", "pill-meta",
        (names.get(log.medication_id) || "Medication") + " · " + log.status + " · " + new Date(log.scheduled_at).toLocaleString()
      )));
    }
    host.append(panel);
  }

  async function init() {
    try {
      const { data, error } = await sb.auth.getSession();
      if (error) throw error;
      if (!data.session) return;
      sessionUser = data.session.user;
      await load();
    } catch (error) {
      say("Care Team could not be loaded: " + error.message);
    }
  }
  init();
})();
