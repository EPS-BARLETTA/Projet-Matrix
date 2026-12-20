'use strict';
// EPS Matrix ouverte depuis le carnet EPS : la classe et l'appel viennent du carnet, les observables et les notes
// partent dans les fiches. Les classes de l'application ouverte seule ne sont ni lues ni modifiées.
(() => {
  if (!CarnetKit.on) return;
  if (/(^|\/)(index|hub|classes|create-class)?(\.html)?$/.test(location.pathname)) { location.replace('class.html?class=carnet'); return; }
  const M = window.EPSMatrix, KEY = 'eps.matrix.v1', byName = new Map(CarnetKit.students.map(p => [p.name, p]));
  const owner = stu => CarnetKit.person(stu.carnet) || byName.get(stu.name);
  const mark = (stu, p) => { stu.carnet = p.id; stu.absent = !p.present; stu.dispense = !!p.excused; };

  // La classe du jour : élèves à jour, évaluations gardées.
  const state = M.loadState();
  let cls = state.classes.find(c => c.id === 'carnet');
  if (!cls) { cls = {id: 'carnet', name: '', students: [], evaluations: [], teacher: '', site: '', color: '#12604d'}; }
  state.classes = [cls];
  cls.name = CarnetKit.className;
  cls.students = CarnetKit.students.map(p => ({id: p.id, name: p.name}));
  const create = M.createEvalStudent;
  M.createEvalStudent = (name, criteria) => {
    const stu = create(name, criteria), p = byName.get(name), g = p ? CarnetKit.groups().findIndex(t => t.students.includes(p.id)) : -1;
    if (p) mark(stu, p);
    if (g >= 0) stu.groupTag = stu.startGroupTag = M.formatGroupTag(g + 1);
    return stu;
  };
  // L'appel est reporté une fois par ouverture ; ensuite ABS et DISP restent modifiables dans la grille.
  const opening = window.name;
  if (sessionStorage.getItem('appel') !== opening) {
    for (const ev of cls.evaluations) if (!ev.archived) {
      const seen = new Set();
      for (const stu of ev.data.students) { const p = owner(stu); if (p) { mark(stu, p); seen.add(p.id); } else { stu.absent = true; stu.dispense = false; } }
      for (const p of CarnetKit.students) if (!seen.has(p.id)) ev.data.students.push(M.createEvalStudent(p.name, ev.data.criteria));
    }
    sessionStorage.setItem('appel', opening);
  }
  M.saveState(state);

  function publish() {
    const evals = JSON.parse(localStorage.getItem(KEY) || '{}').classes?.[0]?.evaluations || [];
    for (const ev of evals) {
      const d = ev.data, shown = d.criteria.filter(c => M.CRITERIA_TYPES[c.type]?.isComment !== true), remarks = d.criteria.filter(c => M.CRITERIA_TYPES[c.type]?.isComment);
      CarnetKit.sync('eval' + ev.id, d.students.map(stu => {
        const p = owner(stu);
        if (!p || stu.absent || stu.dispense) return null;
        const filled = shown.filter(c => stu[c.id]), words = remarks.filter(c => String(stu[c.id] || '').trim()), st = stu.stats || {};
        const rope = (d.ropeMode?.teams || []).flatMap(t => (t.evaluations || []).slice(0, 1).flatMap(e => Object.entries(e.scores?.[stu.id]?.roles || {}).flatMap(([role, r]) => (r.observables || []).filter(o => o.value).map(o => ({group: 'Cordée · ' + role, label: o.label, value: o.value})))));
        const free = [['niveau', 'Niveau'], ['projet1', 'Projet 1'], ['projet2', 'Projet 2'], ['commentaire', 'Observation'], ['freeNote', 'Note libre']].filter(([k]) => String(stu[k] || '').trim());
        if (!filled.length && !words.length && !st.played && !rope.length && !free.length) return null;
        const lines = filled.map(c => `${c.label || 'Critère'} : ${stu[c.id]}`), note = d.showNote && d.criteria.length ? M.computeStudentNote(ev, stu) : '—';
        return {who: [p.id], title: ev.activity, summary: ev.activity + (note !== '—' ? ` · ${note.replace('.', ',')}/20` : filled.length ? ` · ${filled.length}/${shown.length} critère${shown.length > 1 ? 's' : ''}` : ''),
          badges: [st.played ? `${st.wins} V / ${st.losses} D` : '', ...lines.filter(x => x.length <= 40)].filter(Boolean).slice(0, 5),
          details: [...filled.map(c => ({group: 'Critère', label: c.label || 'Critère', value: String(stu[c.id])})), ...words.map(c => ({group: 'Remarque', label: c.label || 'Commentaire', value: String(stu[c.id]).slice(0, 600)})),
            ...free.map(([k, label]) => ({group: 'Remarque', label, value: String(stu[k]).slice(0, 600)})), ...rope].slice(0, 39)};
      }).filter(Boolean));
    }
  }
  CarnetKit.onSave(publish);
  if (CarnetKit.newDay) { publish(); CarnetKit.settle(); }

  const style = document.createElement('style');
  style.textContent = 'a[href="classes.html"],a[href="create-class.html"],a[href="hub.html"],#btnEditClass,#btnDeleteClass,#btnBackupClass,#btnRestoreClassBackup{display:none!important}';
  document.head.append(style);
})();
