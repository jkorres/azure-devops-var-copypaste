// ==UserScript==
// @name         Azure DevOps Variable Group Copy/Paste Extended (Cell Activation Fix)
// @namespace    https://yourdomain.local
// @version      1.8
// @description  Copy/paste variable groups in Azure DevOps Variable Group editor, correctly activates each cell before editing inputs
// @author       John
// @match        https://dev.azure.com/*_library?itemType=VariableGroups&view=VariableGroupView*
// @grant        none
// @updateURL    https://raw.githubusercontent.com/jkorres/azure-devops-var-copypaste/main/azure-devops-var-copypaste.user.js
// @downloadURL  https://raw.githubusercontent.com/jkorres/azure-devops-var-copypaste/main/azure-devops-var-copypaste.user.js
// ==/UserScript==

(function () {
  'use strict';
  console.log('[VarCopyPaste] Userscript loaded.');

  // -------------------- UI HELPERS --------------------

  function createButton(label, topOffset, onclick) {
    const btn = document.createElement('button');
    btn.textContent = label;
    Object.assign(btn.style, {
      position: 'fixed',
      top: `${topOffset}px`,
      right: '20px',
      zIndex: 9999,
      background: '#0078d4',
      color: 'white',
      border: 'none',
      padding: '8px 12px',
      borderRadius: '6px',
      cursor: 'pointer',
      fontSize: '13px',
      fontWeight: 'bold'
    });
    btn.onclick = onclick;
    document.body.appendChild(btn);
    console.log(`[VarCopyPaste] ${label} button injected.`);
    return btn;
  }

  function findRows() {
    const rows = Array.from(document.querySelectorAll('.ms-DetailsRow-fields'));
    console.debug(`[VarCopyPaste] Found ${rows.length} variable rows.`);
    return rows;
  }

  function getAddButton() {
    return document.querySelector('button.add-variable-btn');
  }

  // -------------------- COPY --------------------

  async function copyVars() {
    const rows = findRows();
    if (!rows.length) {
      alert('No variable rows found. Make sure the Variable Group editor is open.');
      return;
    }

    const vars = rows.map(row => {
      const nameInput = row.querySelector('input[placeholder="name (required)"]');
      const valueInput = row.querySelector('input[placeholder="value"]');

      let name = '';
      let value = '';

      if (nameInput || valueInput) {
        name = nameInput?.value?.trim() || '';
        value = valueInput?.value?.trim() || '';
      } else {
        const cells = row.querySelectorAll('.ms-DetailsRow-cell .flat-view-text-preserve');
        name = cells[0]?.innerText?.trim() || '';
        value = cells[1]?.innerText?.trim() || '';
      }

      return { name, value };
    });

    const json = JSON.stringify(vars, null, 2);
    await navigator.clipboard.writeText(json);
    alert(`Copied ${vars.length} variables to clipboard.`);
    console.log('[VarCopyPaste] Copied variables:', vars);
  }

  // -------------------- CELL-AWARE VALUE SETTER --------------------

  async function setValue(row, name, value) {
    const activators = row.querySelectorAll('.propagate-keydown-event');
    const nameActivator = activators[0];
    const valueActivator = activators[1];

    // --- Name field ---
    if (nameActivator) {
      nameActivator.click();
      let nameInput;
      for (let i = 0; i < 10; i++) {
        nameInput = row.querySelector('input[placeholder="name (required)"]');
        if (nameInput) break;
        await new Promise(r => setTimeout(r, 100));
      }
      if (!nameInput) {
        console.warn(`[VarCopyPaste] Could not find name input for "${name}"`);
      } else {
        nameInput.value = name;
        nameInput.dispatchEvent(new Event('input', { bubbles: true }));
        nameInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } else {
      console.warn(`[VarCopyPaste] No name activator found for row ${name}`);
    }

    // --- Value field ---
    if (valueActivator) {
      valueActivator.click();
      let valueInput;
      for (let i = 0; i < 10; i++) {
        valueInput = row.querySelector('input[placeholder="value"]');
        if (valueInput) break;
        await new Promise(r => setTimeout(r, 100));
      }
      if (!valueInput) {
        console.warn(`[VarCopyPaste] Could not find value input for "${name}"`);
        return;
      }
      valueInput.value = value;
      valueInput.dispatchEvent(new Event('input', { bubbles: true }));
      valueInput.dispatchEvent(new Event('change', { bubbles: true }));
      console.log(`[VarCopyPaste] Set value for "${name}" successfully.`);
    } else {
      console.warn(`[VarCopyPaste] No value activator found for row ${name}`);
    }
  }

  // -------------------- PASTE CORE --------------------

  async function doPaste(vars) {
    const addBtn = getAddButton();
    const existingRows = findRows();

    const existingMap = new Map();
    for (const r of existingRows) {
      const nameInput = r.querySelector('input[placeholder="name (required)"]');
      const nameText = nameInput?.value?.trim() ||
        r.querySelector('.ms-DetailsRow-cell .flat-view-text-preserve')?.innerText?.trim() ||
        '';
      if (nameText) existingMap.set(nameText, r);
    }

    for (const v of vars) {
      let row = existingMap.get(v.name);
      if (!row && addBtn) {
        addBtn.click();
        await new Promise(r => setTimeout(r, 400));
        const allRows = findRows();
        row = allRows[allRows.length - 1];
        existingMap.set(v.name, row);
        console.debug(`[VarCopyPaste] Added new row for ${v.name}`);
      }
      if (row) await setValue(row, v.name, v.value);
    }

    alert(`Pasted ${vars.length} variables (added or updated).`);
    console.log('[VarCopyPaste] Pasted variables:', vars);
  }

  async function pasteVars() {
    let text;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      alert('Clipboard access denied. Check permissions.');
      return;
    }

    let vars;
    try {
      vars = JSON.parse(text);
    } catch {
      alert('Clipboard JSON is invalid.');
      return;
    }

    if (!Array.isArray(vars)) {
      alert('Clipboard JSON must be an array of {name, value} objects.');
      return;
    }

    await doPaste(vars);
  }

  // -------------------- PASTE SPECIAL --------------------

  function pasteSpecial() {
    const overlay = document.createElement('div');
    Object.assign(overlay.style, {
      position: 'fixed',
      top: 0,
      left: 0,
      width: '100%',
      height: '100%',
      background: 'rgba(0,0,0,0.5)',
      zIndex: 10000,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    });

    const modal = document.createElement('div');
    Object.assign(modal.style, {
      background: 'white',
      padding: '20px',
      borderRadius: '8px',
      width: '600px',
      maxHeight: '80%',
      display: 'flex',
      flexDirection: 'column'
    });

    const title = document.createElement('h3');
    title.textContent = 'Paste Special – Enter JSON manually';
    title.style.marginBottom = '10px';

    const textarea = document.createElement('textarea');
    Object.assign(textarea.style, {
      width: '100%',
      height: '300px',
      fontFamily: 'monospace',
      fontSize: '13px',
      marginBottom: '10px'
    });

    const btnBar = document.createElement('div');
    btnBar.style.textAlign = 'right';

    const applyBtn = document.createElement('button');
    applyBtn.textContent = 'Apply';
    Object.assign(applyBtn.style, {
      background: '#0078d4',
      color: 'white',
      border: 'none',
      padding: '8px 12px',
      borderRadius: '6px',
      cursor: 'pointer',
      marginRight: '8px'
    });

    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = 'Cancel';
    Object.assign(cancelBtn.style, {
      background: '#ccc',
      border: 'none',
      padding: '8px 12px',
      borderRadius: '6px',
      cursor: 'pointer'
    });

    btnBar.appendChild(applyBtn);
    btnBar.appendChild(cancelBtn);
    modal.appendChild(title);
    modal.appendChild(textarea);
    modal.appendChild(btnBar);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    cancelBtn.onclick = () => overlay.remove();

    applyBtn.onclick = async () => {
      let vars;
      try {
        vars = JSON.parse(textarea.value);
      } catch {
        alert('Invalid JSON.');
        return;
      }
      if (!Array.isArray(vars)) {
        alert('JSON must be an array of {name, value} objects.');
        return;
      }
      overlay.remove();
      await doPaste(vars);
    };
  }

  // -------------------- INIT --------------------

  function waitForGrid() {
    const interval = setInterval(() => {
      const rows = findRows();
      if (rows.length > 0 || document.querySelector('button.add-variable-btn')) {
        clearInterval(interval);
        createButton('Copy Vars', 120, copyVars);
        createButton('Paste Vars', 160, pasteVars);
        createButton('Paste Special', 200, pasteSpecial);
        console.log('[VarCopyPaste] Buttons created after grid detected.');
      }
    }, 1000);
  }

  waitForGrid();
})();
