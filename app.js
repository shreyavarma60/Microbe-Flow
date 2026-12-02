const currentRole = sessionStorage.getItem('mf_role');
const currentUser = sessionStorage.getItem('mf_user');

if (!currentRole || !currentUser) {
    window.location.href = 'login.html';
}

let speciesData = {};
let currentSimulationEfficiency = 50;
let isCellLysisState = false;
let databaseInstance = null;

function logout() {
    sessionStorage.clear();
    window.location.href = 'login.html';
}

// ----------------------------------------------------
// 1. INITIALIZE & FETCH LIVE DATA
// ----------------------------------------------------
async function loadStrainsFromSQLite() {
    databaseInstance = getDB();
    
    // Auto-register current logged in user if not in personnel table
    ensureCurrentAccountTracked();

    const res = databaseInstance.exec("SELECT name, min_ph, max_ph, opt_temp_min, opt_temp_max, max_press, metals, mechanism FROM strains ORDER BY name ASC");
    
    speciesData = {};
    if (res.length > 0) {
        res[0].values.forEach(row => {
            speciesData[row[0]] = {
                optpH: [row[1], row[2]],
                optTemp: [row[3], row[4]],
                maxPress: row[5],
                metals: row[6].split(','),
                mech: row[7]
            };
        });
    }

    populateStrainDropdowns();
    renderKnowledgeGrid();
    applyRoleView();
    renderLivePersonnel();
}

function ensureCurrentAccountTracked() {
    if (!databaseInstance || !currentUser) return;
    const checkStmt = databaseInstance.prepare("SELECT id FROM users WHERE username = :u");
    checkStmt.bind({ ':u': currentUser });
    const exists = checkStmt.step();
    checkStmt.free();

    if (!exists) {
        let defaultProc = "Effluent Monitoring";
        if (currentRole === 'admin') defaultProc = "Plant Command & Oversight";
        else if (currentRole === 'researcher') defaultProc = "Bioreactor Kinetics Analysis";
        
        const insertStmt = databaseInstance.prepare("INSERT INTO users (username, password, role, assigned_process, status) VALUES (:u, '123', :role, :proc, 'Active')");
        insertStmt.run({ ':u': currentUser, ':role': currentRole, ':proc': defaultProc });
        insertStmt.free();
        saveDB();
    }
}

function applyRoleView() {
    const badge = document.getElementById('role-badge');
    if (badge) {
        badge.innerText = `${currentUser} (${currentRole})`;
        badge.className = 'role-badge ' + currentRole;
    }

    ['student', 'researcher', 'admin'].forEach(r => {
        const el = document.getElementById('interface-' + r);
        if (el) el.classList.add('hidden');
    });
    
    const activeInterface = document.getElementById('interface-' + currentRole);
    if (activeInterface) activeInterface.classList.remove('hidden');

    runSimulation();
}

function populateStrainDropdowns() {
    const selects = document.querySelectorAll('.strain-select');
    selects.forEach((select, idx) => {
        const prevVal = select.value;
        select.innerHTML = '';
        Object.keys(speciesData).forEach(strain => {
            const opt = document.createElement('option');
            opt.value = strain;
            opt.innerText = strain;
            select.appendChild(opt);
        });
        if (prevVal && speciesData[prevVal]) {
            select.value = prevVal;
        } else if (idx === 1 && Object.keys(speciesData).length > 1) {
            select.selectedIndex = 1;
        }
    });
}

function renderKnowledgeGrid() {
    const grid = document.getElementById('knowledge-grid');
    if (!grid) return;
    grid.innerHTML = '';
    
    Object.keys(speciesData).forEach((name, index) => {
        const data = speciesData[name];
        const card = document.createElement('div');
        card.style.background = 'rgba(15, 23, 42, 0.6)';
        card.style.padding = '15px';
        card.style.borderRadius = '10px';
        card.style.border = '1px solid var(--border-color)';
        
        card.innerHTML = `
            <h4 style="color: var(--accent-researcher); margin-bottom:6px;">${index + 1}. ${name}</h4>
            <p style="font-size: 0.82rem; color: var(--text-muted); line-height:1.5;">
                • <strong>pH Range:</strong> ${data.optpH[0]} - ${data.optpH[1]}<br>
                • <strong>Pressure Limit:</strong> ${data.maxPress} Bar<br>
                • <strong>Target Metals:</strong> ${data.metals.join(', ')}<br>
                • <strong>Mechanism:</strong> ${data.mech}
            </p>
        `;
        grid.appendChild(card);
    });
}

// ----------------------------------------------------
// 2. LIVE REAL-TIME AUTOMATIC POLLING & DELETE
// ----------------------------------------------------
const liveActivities = [
    "Lead Biosorption Assay",
    "pH Calibration Routine",
    "Bioreactor Alpha Flush",
    "Cell Density Sampling",
    "Membrane Pressure Analysis",
    "Effluent Purity Titration",
    "Plant Command & Oversight"
];

function updateSimulatedLiveActivity() {
    if (!databaseInstance) return;
    
    const res = databaseInstance.exec("SELECT id, role, username FROM users");
    if (res.length > 0 && res[0].values.length > 0) {
        const workers = res[0].values;
        const target = workers[Math.floor(Math.random() * workers.length)];
        const targetId = target[0];
        const targetRole = target[1];
        const targetName = target[2];

        let newStatus = Math.random() > 0.3 ? "Active" : "Break";
        if (targetName === currentUser) newStatus = "Active";

        let newProc = liveActivities[Math.floor(Math.random() * liveActivities.length)];
        if (targetRole === 'admin') newProc = "Plant Command & Oversight";

        const updateStmt = databaseInstance.prepare("UPDATE users SET assigned_process = :p, status = :s WHERE id = :id");
        updateStmt.run({ ':p': newProc, ':s': newStatus, ':id': targetId });
        updateStmt.free();
        saveDB();
    }
    
    renderLivePersonnel();
}

function renderLivePersonnel() {
    if (!databaseInstance) return;
    const tbody = document.getElementById('admin-personnel-tbody');
    if (!tbody) return;

    const res = databaseInstance.exec("SELECT username, role, assigned_process, status FROM users ORDER BY (username = '" + currentUser + "') DESC, id DESC");
    tbody.innerHTML = '';

    if (res.length > 0) {
        res[0].values.forEach(row => {
            const username = row[0];
            const role = row[1];
            const process = row[2] || 'System Monitoring';
            const status = row[3] || 'Active';

            let statusColor = '#34d399';
            if (status.toLowerCase() === 'break') statusColor = '#fbbf24';
            else if (status.toLowerCase() === 'standby') statusColor = '#94a3b8';

            const isCurrent = (username === currentUser);

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>
                    <strong>${username}</strong> ${isCurrent ? '<span style="color:#38bdf8; font-size:0.7rem;">(YOU)</span>' : ''}
                    <div style="font-size:0.75rem; color:var(--text-muted);">${role.toUpperCase()}</div>
                </td>
                <td style="color:#e2e8f0; font-size:0.85rem;">${process}</td>
                <td><span style="color:${statusColor}; font-weight:700; font-size:0.82rem;">● ${status}</span></td>
                <td style="text-align: center;">
                    ${isCurrent ? '<span style="color:var(--text-muted); font-size:0.75rem;">—</span>' : 
                    `<button onclick="deletePersonnel('${username}')" style="background: rgba(239, 68, 68, 0.2); border: 1px solid #ef4444; color: #fca5a5; padding: 3px 8px; border-radius: 6px; cursor: pointer; font-size: 0.75rem; font-weight: bold;">✕ Delete</button>`}
                </td>
            `;
            tbody.appendChild(tr);
        });
    } else {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; color:var(--text-muted); padding: 12px;">No personnel registered yet.</td></tr>`;
    }
}

function deletePersonnel(username) {
    if (!confirm(`Are you sure you want to remove ${username} from the facility database?`)) {
        return;
    }

    const stmt = databaseInstance.prepare("DELETE FROM users WHERE username = :u");
    stmt.run({ ':u': username });
    stmt.free();

    renderLivePersonnel();
}

// ----------------------------------------------------
// 3. CALCULATION & SIMULATION
// ----------------------------------------------------
function runSimulation() {
    if (currentRole === 'student') runStudentLogic();
    else if (currentRole === 'researcher') runResearcherLogic();
    else if (currentRole === 'admin') runAdminLogic();
}

function runStudentLogic() {
    const metal = document.getElementById('s-metal').value;
    const conc = parseFloat(document.getElementById('s-conc').value);
    const ph = parseFloat(document.getElementById('s-ph').value);
    const strain = document.getElementById('s-strain').value || Object.keys(speciesData)[0];

    document.getElementById('s-conc-val').innerText = conc + ' ppm';
    document.getElementById('s-ph-val').innerText = ph;

    const data = speciesData[strain] || speciesData[Object.keys(speciesData)[0]];
    let eff = 85;

    if (ph < data.optpH[0] || ph > data.optpH[1]) eff -= 30;
    if (data.metals.includes(metal)) eff += 10; else eff -= 20;
    if (conc > 120) eff -= (conc - 120) * 0.2;

    eff = Math.max(10, Math.min(98, Math.round(eff)));
    currentSimulationEfficiency = eff;
    isCellLysisState = eff < 30;

    document.getElementById('s-eff-text').innerText = eff + '%';
    const bar = document.getElementById('s-eff-bar');
    bar.style.width = eff + '%';
    bar.style.backgroundColor = eff > 70 ? '#10b981' : eff > 40 ? '#f59e0b' : '#ef4444';

    document.getElementById('student-rec-box').innerHTML = 
        `<strong>Selected:</strong> ${strain} for ${metal} removal (${conc} ppm) at pH ${ph}.<br>` +
        (eff > 70 ? "✅ Excellent condition! Water purification proceeding normally." : "⚠️ Low efficiency! Adjust pH towards neutral or reduce concentration.");

    document.getElementById('student-concept-text').innerHTML = 
        `• <strong>Metal Toxicity (${conc} ppm):</strong> High concentration creates osmotic pressure on cell walls.<br>` +
        `• <strong>Why pH Matters:</strong> Bacterial enzymes denature outside pH ${data.optpH[0]}-${data.optpH[1]}.<br>` +
        `• <strong>Mechanism:</strong> ${strain} uses <em>${data.mech}</em> to remove ${metal}.`;

    document.getElementById('s-reactor-status').innerText = eff > 70 ? "Status: Water Purification Active" : "Status: Low Microbial Efficiency";
}

function runResearcherLogic() {
    const metal = document.getElementById('r-metal').value;
    const conc = parseFloat(document.getElementById('r-conc').value);
    const ph = parseFloat(document.getElementById('r-ph').value);
    const press = parseFloat(document.getElementById('r-press').value);
    const strain = document.getElementById('r-strain').value || Object.keys(speciesData)[0];

    document.getElementById('r-conc-val').innerText = conc;
    document.getElementById('r-ph-val').innerText = ph;
    document.getElementById('r-press-val').innerText = press + ' Bar';

    const data = speciesData[strain] || speciesData[Object.keys(speciesData)[0]];
    let score = 90;

    let pressureFailure = press > data.maxPress;
    if (pressureFailure) score -= 50;
    if (ph < data.optpH[0] || ph > data.optpH[1]) score -= 25;
    if (!data.metals.includes(metal)) score -= 20;

    score = Math.max(10, Math.min(99, Math.round(score)));
    currentSimulationEfficiency = score;
    isCellLysisState = pressureFailure;

    const alertBox = document.getElementById('r-alert-box');
    if (pressureFailure) {
        alertBox.className = 'alert alert-warning';
        alertBox.innerHTML = `<strong>⚠️ CELL LYSIS ALERT:</strong> Pressure (${press} Bar) exceeds ${strain}'s limit (${data.maxPress} Bar). Cells bursting!`;
        document.getElementById('r-reactor-status').innerText = "CRITICAL: CELL LYSIS OCCURRING";
        document.getElementById('r-reactor-status').style.color = "#f87171";
    } else {
        alertBox.className = 'alert alert-info';
        alertBox.innerHTML = `<strong>✅ OPTIMAL CONDITIONS:</strong> ${strain} functioning normally under ${press} Bar pressure.`;
        document.getElementById('r-reactor-status').innerText = "Status: Optimal Purification";
        document.getElementById('r-reactor-status').style.color = "#34d399";
    }

    document.getElementById('r-score-text').innerText = score + '%';
    document.getElementById('r-score-bar').style.width = score + '%';

    const tbody = document.getElementById('r-timeseries-body');
    tbody.innerHTML = '';
    let currentConc = conc;

    for (let min = 0; min <= 180; min += 30) {
        if (min > 0) {
            let step = (score / 100) * 0.22 * currentConc;
            currentConc = Math.max(0, currentConc - step);
        }
        let curEff = Math.round(((conc - currentConc) / conc) * 100);

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>+${min}m</td>
            <td><strong>${curEff}%</strong></td>
            <td>${currentConc.toFixed(1)} ppm</td>
            <td>${pressureFailure ? '❌ Cell Lysis' : 'Active'}</td>
        `;
        tbody.appendChild(tr);
    }
}

function runAdminLogic() {
    currentSimulationEfficiency = 88;
    isCellLysisState = false;
    renderLivePersonnel();
}

function renderComparison() {
    const s1 = document.getElementById('cmp-strain1').value || Object.keys(speciesData)[0];
    const s2 = document.getElementById('cmp-strain2').value || Object.keys(speciesData)[1];
    const d1 = speciesData[s1];
    const d2 = speciesData[s2];

    if (d1) {
        document.getElementById('cmp-body1').innerHTML = `
            • <strong>Optimal pH:</strong> ${d1.optpH[0]} - ${d1.optpH[1]}<br>
            • <strong>Pressure Tolerance:</strong> ${d1.maxPress} Bar<br>
            • <strong>Target Metals:</strong> ${d1.metals.join(', ')}<br>
            • <strong>Mechanism:</strong> ${d1.mech}
        `;
    }

    if (d2) {
        document.getElementById('cmp-body2').innerHTML = `
            • <strong>Optimal pH:</strong> ${d2.optpH[0]} - ${d2.optpH[1]}<br>
            • <strong>Pressure Tolerance:</strong> ${d2.maxPress} Bar<br>
            • <strong>Target Metals:</strong> ${d2.metals.join(', ')}<br>
            • <strong>Mechanism:</strong> ${d2.mech}
        `;
    }
}

function switchTab(tab, btnElement) {
    const tabs = document.querySelectorAll('.nav-tab');
    tabs.forEach(btn => btn.classList.remove('active'));
    if (btnElement) btnElement.classList.add('active');

    ['simulation', 'compare', 'knowledge', 'about'].forEach(t => {
        const el = document.getElementById('tab-' + t);
        if (el) el.classList.add('hidden');
    });
    
    const activeTab = document.getElementById('tab-' + tab);
    if (activeTab) activeTab.classList.remove('hidden');

    if (tab === 'simulation') {
        applyRoleView();
    } else if (tab === 'compare') {
        renderComparison();
    }
}

function addCustomStrainToSql() {
    const name = document.getElementById('c-name').value.trim();
    const phMin = parseFloat(document.getElementById('c-ph-min').value);
    const phMax = parseFloat(document.getElementById('c-ph-max').value);
    const press = parseFloat(document.getElementById('c-press').value);
    const mech = document.getElementById('c-mech').value.trim() || 'Custom Biosorption';
    
    const metalsSelect = document.getElementById('c-metals');
    const selectedMetals = Array.from(metalsSelect.selectedOptions).map(option => option.value);

    if (!name) return alert('Enter strain name');
    if (speciesData[name]) return alert('Strain already exists in database');

    const metalsStr = selectedMetals.length > 0 ? selectedMetals.join(',') : 'Lead';

    const stmt = databaseInstance.prepare("INSERT INTO strains (name, min_ph, max_ph, opt_temp_min, opt_temp_max, max_press, metals, mechanism) VALUES (:n, :pmin, :pmax, 25, 37, :press, :met, :mech)");
    stmt.run({
        ':n': name,
        ':pmin': phMin,
        ':pmax': phMax,
        ':press': press,
        ':met': metalsStr,
        ':mech': mech
    });
    stmt.free();
    saveDB();

    alert(`✅ Strain "${name}" written live into SQLite!`);
    document.getElementById('c-name').value = '';
    loadStrainsFromSQLite();
}

function initCanvasAnimation(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let particles = Array.from({ length: 25 }, () => ({
        x: Math.random() * 300, y: Math.random() * 200,
        radius: Math.random() * 4 + 3,
        vx: (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.5) * 1.5
    }));

    let metals = Array.from({ length: 30 }, () => ({
        x: Math.random() * 300, y: Math.random() * 200,
        radius: 2,
        vx: (Math.random() - 0.5) * 0.8, vy: (Math.random() - 0.5) * 0.8
    }));

    function animate() {
        if (canvas.parentElement && canvas.offsetWidth > 0) {
            canvas.width = canvas.parentElement.clientWidth;
            canvas.height = 240;

            let purityRatio = currentSimulationEfficiency / 100;
            let r = Math.round(80 * (1 - purityRatio));
            let g = Math.round(60 + 120 * purityRatio);
            let b = Math.round(40 + 180 * purityRatio);

            ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            let visibleMetals = Math.round(metals.length * (1 - purityRatio * 0.8));
            ctx.fillStyle = '#1e1b4b';
            for (let i = 0; i < visibleMetals; i++) {
                let m = metals[i];
                m.x += m.vx; m.y += m.vy;
                if (m.x < 0 || m.x > canvas.width) m.vx *= -1;
                if (m.y < 0 || m.y > canvas.height) m.vy *= -1;

                ctx.beginPath();
                ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
                ctx.fill();
            }

            particles.forEach(p => {
                p.x += p.vx; p.y += p.vy;
                if (p.x < 0 || p.x > canvas.width) p.vx *= -1;
                if (p.y < 0 || p.y > canvas.height) p.vy *= -1;

                ctx.beginPath();
                if (isCellLysisState) {
                    ctx.fillStyle = '#f87171';
                    ctx.arc(p.x, p.y, p.radius * 1.4, 0, Math.PI * 1.5);
                } else {
                    ctx.fillStyle = purityRatio > 0.6 ? '#34d399' : '#fbbf24';
                    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                }
                ctx.fill();
            });
        }
        requestAnimationFrame(animate);
    }
    animate();
}

function exportPDFReport() {
    const metal = currentRole === 'student' ? document.getElementById('s-metal').value : document.getElementById('r-metal').value;
    const conc = currentRole === 'student' ? document.getElementById('s-conc').value : document.getElementById('r-conc').value;
    const ph = currentRole === 'student' ? document.getElementById('s-ph').value : document.getElementById('r-ph').value;
    const strain = currentRole === 'student' ? document.getElementById('s-strain').value : document.getElementById('r-strain').value;
    const press = currentRole === 'researcher' ? document.getElementById('r-press').value : 'Standard (1.0 Bar)';

    const report = document.createElement('div');
    report.style.padding = '30px';
    report.style.background = '#ffffff';
    report.style.color = '#000000';
    report.innerHTML = `
        <h1 style="color:#6366f1;">MICROBE FLOW SIMULATION REPORT</h1>
        <p><strong>Operator:</strong> ${currentUser} (${currentRole.toUpperCase()})</p>
        <p><strong>Strain:</strong> ${strain}</p>
        <p><strong>Metal:</strong> ${metal} (${conc} ppm)</p>
        <p><strong>pH:</strong> ${ph}</p>
        <p><strong>Pressure:</strong> ${press} Bar</p>
        <h2>Efficiency: ${currentSimulationEfficiency}%</h2>
    `;
    html2pdf().from(report).save(`MicrobeFlow_${strain}.pdf`);
}

// ----------------------------------------------------
// 4. BOOTSTRAP & REAL-TIME POLLING
// ----------------------------------------------------
window.onload = function() {
    loadStrainsFromSQLite();
    initCanvasAnimation('student-reactor-canvas');
    initCanvasAnimation('researcher-reactor-canvas');
    initCanvasAnimation('admin-reactor-canvas');

    setInterval(updateSimulatedLiveActivity, 3000);
};