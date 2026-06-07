// ─────────────────────────────────────────────
//  INFERENCE ENGINE
// ─────────────────────────────────────────────

let treeData  = null;
let testCases = [];

async function loadTree() {
  try {
    const res = await fetch('./tree.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    treeData  = json.tree;
    testCases = json.testCases || [];
    renderTree(treeData);
    initForm();
    renderTestCases();
  } catch (err) {
    document.getElementById('load-error').textContent =
      `Could not load tree.json: ${err.message}`;
  }
}

// Walk the tree based on yes/no answers, recording every decision step
function diagnose(node, answers, path = []) {
  if (node.diagnosis) {
    return { diagnosis: node.diagnosis, description: node.description, path };
  }

  const answer = answers[node.attribute];
  if (answer === undefined) return null;

  const step = {
    nodeId:    node.id,
    question:  node.question,
    attribute: node.attribute,
    answer,
  };

  const next = answer === 'yes' ? node.yes : node.no;
  if (!next) return null;

  return diagnose(next, answers, [...path, step]);
}


// ─────────────────────────────────────────────
//  TABS
// ─────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${target}`).classList.add('active');
      // Re-highlight SVG if switching back to tree tab after a manual diagnosis
      if (target === 'tree') {
        // highlights persist — no action needed
      }
    });
  });
});


// ─────────────────────────────────────────────
//  INTERACTIVE FORM
// ─────────────────────────────────────────────

function collectNodes(node, acc = []) {
  if (!node || node.diagnosis) return acc;
  // Only add if not already present (tree may reuse attribute names across branches)
  if (!acc.find(n => n.attribute === node.attribute)) acc.push(node);
  collectNodes(node.yes, acc);
  collectNodes(node.no,  acc);
  return acc;
}

function initForm() {
  const nodes = collectNodes(treeData);
  const form  = document.getElementById('symptom-form');
  form.innerHTML = '';

  nodes.forEach(node => {
    const fieldset = document.createElement('fieldset');
    fieldset.dataset.attribute = node.attribute;
    fieldset.innerHTML = `
      <legend>${node.question}</legend>
      <label class="radio-opt">
        <input type="radio" name="${node.attribute}" value="yes"> Yes
      </label>
      <label class="radio-opt">
        <input type="radio" name="${node.attribute}" value="no"> No
      </label>
    `;
    form.appendChild(fieldset);
  });

  document.getElementById('diagnose-btn').addEventListener('click', runDiagnosis);
  document.getElementById('reset-btn').addEventListener('click', resetAll);
}

function runDiagnosis() {
  const inputs  = document.getElementById('symptom-form').querySelectorAll('input[type=radio]:checked');
  const answers = {};
  inputs.forEach(i => { answers[i.name] = i.value; });

  const result = diagnose(treeData, answers);
  clearHighlights();
  renderPath(result, 'path-steps');
  renderResult(result);
}

function resetAll() {
  document.getElementById('symptom-form').querySelectorAll('input').forEach(i => i.checked = false);
  clearHighlights();
  document.getElementById('result-box').classList.add('hidden');
  document.getElementById('path-steps').innerHTML = '';
}


// ─────────────────────────────────────────────
//  PATH DISPLAY (shared by manual + test cases)
// ─────────────────────────────────────────────

function renderPath(result, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';

  if (!result) {
    container.innerHTML = '<p class="incomplete">Please answer all questions above.</p>';
    return;
  }

  result.path.forEach((step, i) => {
    const el = document.createElement('div');
    el.className = 'path-step';
    el.innerHTML = `
      <span class="step-num">${i + 1}</span>
      <span class="step-q">${step.question}</span>
      <span class="step-a ${step.answer}">${step.answer.toUpperCase()}</span>
    `;
    container.appendChild(el);
  });
}

function highlightPath(result) {
  clearHighlights();
  if (!result) return;

  result.path.forEach(step => {
    const svgNode = document.getElementById(`svg-node-${step.nodeId}`);
    if (svgNode) svgNode.classList.add('visited');
  });

  const leafId = getLeafId(treeData, result.path);
  const leafEl = document.getElementById(`svg-node-${leafId}`);
  if (leafEl) leafEl.classList.add('leaf-reached');
}

function getLeafId(node, path) {
  let cur = node;
  for (const step of path) {
    cur = step.answer === 'yes' ? cur.yes : cur.no;
  }
  return cur ? cur.id : null;
}

function clearHighlights() {
  document.querySelectorAll('.visited, .leaf-reached').forEach(el => {
    el.classList.remove('visited', 'leaf-reached');
  });
}

function renderResult(result) {
  const box = document.getElementById('result-box');
  if (!result) { box.classList.add('hidden'); return; }
  document.getElementById('result-diagnosis').textContent  = result.diagnosis;
  document.getElementById('result-description').textContent = result.description;
  box.classList.remove('hidden');
}


// ─────────────────────────────────────────────
//  AUTOMATED TEST CASES
// ─────────────────────────────────────────────

function renderTestCases() {
  const container = document.getElementById('test-cases-list');
  container.innerHTML = '';

  if (!testCases.length) {
    container.innerHTML = '<p class="incomplete">No test cases defined in tree.json.</p>';
    return;
  }

  testCases.forEach((tc, idx) => {
    const result = diagnose(treeData, tc.answers);

    const card = document.createElement('div');
    card.className = 'test-card';
    card.dataset.caseIdx = idx;

    // Build path HTML
    let pathHTML = '';
    if (result) {
      result.path.forEach((step, i) => {
        pathHTML += `
          <div class="path-step">
            <span class="step-num">${i + 1}</span>
            <span class="step-q">${step.question}</span>
            <span class="step-a ${step.answer}">${step.answer.toUpperCase()}</span>
          </div>`;
      });
    } else {
      pathHTML = '<p class="incomplete">Incomplete answers — could not reach a diagnosis.</p>';
    }

    card.innerHTML = `
      <div class="test-card-header">
        <div class="test-card-title">
          <span class="test-badge">${idx + 1}</span>
          ${tc.label}
        </div>
        ${result
          ? `<span class="test-diagnosis">${result.diagnosis}</span>`
          : `<span class="test-diagnosis error">No result</span>`}
      </div>
      <p class="test-notes">${tc.notes}</p>
      <div class="test-path-label">Decision Path</div>
      <div class="test-path">${pathHTML}</div>
      ${result ? `<div class="test-description">${result.description}</div>` : ''}
      <button class="highlight-btn" data-idx="${idx}">Highlight in Tree ↗</button>
    `;

    container.appendChild(card);
  });

  // Wire up highlight buttons
  container.querySelectorAll('.highlight-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx    = parseInt(btn.dataset.idx);
      const tc     = testCases[idx];
      const result = diagnose(treeData, tc.answers);

      // Switch to tree tab
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      document.querySelector('[data-tab="tree"]').classList.add('active');
      document.getElementById('tab-tree').classList.add('active');

      highlightPath(result);

      // Also populate the sidebar path display
      renderPath(result, 'path-steps');
      renderResult(result);

      // Scroll tree into view
      document.getElementById('tree-svg').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}


// ─────────────────────────────────────────────
//  VISUAL TREE RENDERER (SVG)
// ─────────────────────────────────────────────

const NODE_W = 160;
const NODE_H = 48;
const H_GAP  = 24;
const V_GAP  = 72;

function measureTree(node) {
  if (!node) return { width: NODE_W };
  if (node.diagnosis) return { width: NODE_W, node, isLeaf: true };
  const left  = measureTree(node.yes);
  const right = measureTree(node.no);
  return { width: left.width + H_GAP + right.width, node, left, right, isLeaf: false };
}

function layoutTree(measured, x, y) {
  const { width, node, left, right, isLeaf } = measured;
  const cx = x + width / 2;
  measured.cx = cx;
  measured.cy = y + NODE_H / 2;
  measured.x  = cx - NODE_W / 2;
  measured.y  = y;
  if (!isLeaf) {
    layoutTree(left,  x,                     y + NODE_H + V_GAP);
    layoutTree(right, x + left.width + H_GAP, y + NODE_H + V_GAP);
  }
}

function emitSVG(measured, elements) {
  const { cx, cy, x, y, node, left, right, isLeaf } = measured;
  if (isLeaf) {
    elements.nodes.push({ id: node.id, x, y, cx, cy, label: node.diagnosis, isLeaf: true });
  } else {
    elements.nodes.push({ id: node.id, x, y, cx, cy, label: node.question, isLeaf: false });
    elements.edges.push({ x1: cx, y1: cy + NODE_H / 2, x2: left.cx,  y2: left.cy  - NODE_H / 2, label: 'Yes' });
    elements.edges.push({ x1: cx, y1: cy + NODE_H / 2, x2: right.cx, y2: right.cy - NODE_H / 2, label: 'No'  });
    emitSVG(left,  elements);
    emitSVG(right, elements);
  }
}

function renderTree(data) {
  const measured = measureTree(data);
  const PADDING  = 40;
  layoutTree(measured, PADDING, PADDING);

  function bounds(m, acc) {
    acc.maxX = Math.max(acc.maxX, m.x + NODE_W);
    acc.maxY = Math.max(acc.maxY, m.y + NODE_H);
    if (!m.isLeaf) { bounds(m.left, acc); bounds(m.right, acc); }
    return acc;
  }
  const { maxX, maxY } = bounds(measured, { maxX: 0, maxY: 0 });
  const svgW = maxX + PADDING;
  const svgH = maxY + PADDING;

  const elements = { nodes: [], edges: [] };
  emitSVG(measured, elements);

  const svgEl = document.getElementById('tree-svg');
  svgEl.setAttribute('viewBox', `0 0 ${svgW} ${svgH}`);
  svgEl.setAttribute('width',  svgW);
  svgEl.setAttribute('height', svgH);

  elements.edges.forEach(e => {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', e.x1); line.setAttribute('y1', e.y1);
    line.setAttribute('x2', e.x2); line.setAttribute('y2', e.y2);
    line.setAttribute('class', 'tree-edge');
    svgEl.appendChild(line);

    const lx = (e.x1 + e.x2) / 2;
    const ly = (e.y1 + e.y2) / 2;
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', lx); text.setAttribute('y', ly);
    text.setAttribute('class', 'edge-label');
    text.textContent = e.label;
    svgEl.appendChild(text);
  });

  elements.nodes.forEach(n => {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('id', `svg-node-${n.id}`);
    g.setAttribute('class', n.isLeaf ? 'tree-node leaf-node' : 'tree-node decision-node');

    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', n.x); rect.setAttribute('y', n.y);
    rect.setAttribute('width', NODE_W); rect.setAttribute('height', NODE_H);
    rect.setAttribute('rx', n.isLeaf ? 24 : 8);

    const words    = n.label.split(' ');
    const midpoint = Math.ceil(words.length / 2);
    const line1    = words.slice(0, midpoint).join(' ');
    const line2    = words.slice(midpoint).join(' ');

    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', n.cx);
    text.setAttribute('y', n.isLeaf || !line2 ? n.cy + 5 : n.cy - 6);

    const tspan1 = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
    tspan1.setAttribute('x', n.cx); tspan1.setAttribute('dy', 0);
    tspan1.textContent = line1;
    text.appendChild(tspan1);

    if (line2) {
      const tspan2 = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
      tspan2.setAttribute('x', n.cx); tspan2.setAttribute('dy', '1.2em');
      tspan2.textContent = line2;
      text.appendChild(tspan2);
    }

    g.appendChild(rect);
    g.appendChild(text);
    svgEl.appendChild(g);
  });
}


// ─────────────────────────────────────────────
//  BOOT
// ─────────────────────────────────────────────
loadTree();
