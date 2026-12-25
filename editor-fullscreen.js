/* Qwery v46: IDE-style full workspace with draggable split panes. */
(() => {
  const configs = [
    { button: 'sql-fullscreen', workspace: () => document.getElementById('question-work'), editor: 'sql' },
    { button: 'pd-fullscreen', workspace: () => document.querySelector('#pandas-practice .pd-work'), editor: 'python' }
  ];
  let active = null;
  let drag = null;

  function editorLayout() {
    requestAnimationFrame(() => {
      window.ReHarshEditors?.sql?.layout?.();
      window.ReHarshEditors?.python?.layout?.();
    });
  }
  function makeSplitter(workspace) {
    if (workspace.querySelector(':scope > .workspace-splitter')) return;
    const splitter = document.createElement('div');
    splitter.className = 'workspace-splitter';
    splitter.tabIndex = 0;
    splitter.setAttribute('role', 'separator');
    splitter.setAttribute('aria-orientation', 'vertical');
    splitter.setAttribute('aria-label', 'Resize question and editor panels');
    splitter.innerHTML = '<span></span>';
    const question = workspace.querySelector(':scope > .question-card, :scope > .pd-question');
    question?.after(splitter);

    const setSplit = (clientX) => {
      const rect = workspace.getBoundingClientRect();
      const pct = Math.min(68, Math.max(25, ((clientX - rect.left) / rect.width) * 100));
      workspace.style.setProperty('--workspace-split', `${pct}%`);
      editorLayout();
    };
    splitter.addEventListener('pointerdown', e => {
      e.preventDefault();
      drag = { splitter, workspace };
      splitter.setPointerCapture?.(e.pointerId);
      document.body.classList.add('workspace-resizing');
    });
    splitter.addEventListener('pointermove', e => {
      if (drag?.splitter === splitter) setSplit(e.clientX);
    });
    const stop = () => {
      if (drag?.splitter === splitter) {
        drag = null;
        document.body.classList.remove('workspace-resizing');
        editorLayout();
      }
    };
    splitter.addEventListener('pointerup', stop);
    splitter.addEventListener('pointercancel', stop);
    splitter.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      const rect = workspace.getBoundingClientRect();
      const current = parseFloat(getComputedStyle(workspace).getPropertyValue('--workspace-split')) || 42;
      const next = Math.min(68, Math.max(25, current + (e.key === 'ArrowRight' ? 2 : -2)));
      workspace.style.setProperty('--workspace-split', `${next}%`);
      editorLayout();
    });
  }

  function updateButtons() {
    configs.forEach(cfg => {
      const button = document.getElementById(cfg.button);
      if (!button) return;
      const on = active === cfg.workspace();
      const label = button.querySelector('span');
      if (label) label.textContent = on ? 'Exit' : 'Expand';
      button.setAttribute('aria-label', on ? 'Exit full workspace' : 'Expand full workspace');
      button.title = on ? 'Exit full workspace (Esc)' : 'Expand question and editor workspace';
      button.classList.toggle('is-active', on);
    });
  }

  async function enter(cfg) {
    const workspace = cfg.workspace();
    if (!workspace) return;
    if (active === workspace) return exit();
    if (active) await exit();
    makeSplitter(workspace);
    workspace.classList.add('qwery-workspace-fullscreen');
    active = workspace;
    try {
      if (workspace.requestFullscreen) await workspace.requestFullscreen();
      else workspace.classList.add('qwery-workspace-fallback');
    } catch (_) {
      workspace.classList.add('qwery-workspace-fallback');
    }
    updateButtons();
    editorLayout();
    setTimeout(editorLayout, 180);
  }
  async function exit() {
    const workspace = active;
    if (!workspace) return;
    if (document.fullscreenElement === workspace) {
      try { await document.exitFullscreen(); } catch (_) {}
    }
    workspace.classList.remove('qwery-workspace-fullscreen', 'qwery-workspace-fallback');
    workspace.style.removeProperty('--workspace-split');
    active = null;
    updateButtons();
    editorLayout();
    setTimeout(editorLayout, 180);
  }

  configs.forEach(cfg => document.getElementById(cfg.button)?.addEventListener('click', () => enter(cfg)));
  document.addEventListener('fullscreenchange', () => {
    if (active && document.fullscreenElement !== active) {
      active.classList.remove('qwery-workspace-fullscreen', 'qwery-workspace-fallback');
      active.style.removeProperty('--workspace-split');
      active = null;
      updateButtons();
      editorLayout();
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && active && !document.fullscreenElement) exit();
  });
  window.addEventListener('resize', editorLayout);
})();
