// ================== Utilities ==================
const $  = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const out = $('#output');
const preview = $('#preview');
const STORAGE_KEY = 'web-code-editor';

// Settings storage key
const SETTINGS_KEY = 'web-code-editor-settings';

const defaultSettings = {
    theme: 'dracula',
    fontSize: 14,
    fontFamily: 'Consolas',
    lineNumbers: true,
    wordWrap: true,
    tabSize: 2,
    showLeftPanel: true,
    showRightPanel: true,
    panelSize: 'medium'
};

let currentSettings = { ...defaultSettings };

const escapeHtml = s => 
    String(s).replace(/[&<>"]/g, c => ({
        '&':'&amp;',
        '<':'&lt;',
        '>':'&gt;',
        '"':'&quot;'
    }[c]));

function log(msg,type='info'){
    const color = type==='error' ? 'var(--err)' : type==='warn' ? 'var(--warn)' : 'var(--brand)';
    const time = new Date().toLocaleTimeString();
    const line = document.createElement('div');
    line.innerHTML = `<span style="color:${color}">[${time}]</span> ${escapeHtml(msg)}`;
    out.appendChild(line);
    out.scrollTop = out.scrollHeight;
}

function clearOut(){ out.innerHTML=''; }
$('#clearOut')?.addEventListener('click', clearOut);

// ================== ACE Editors ==================
function makeEditor(id, mode){
    const ed = ace.edit(id, {
    theme: `ace/theme/${currentSettings.theme}`,
    mode,
    tabSize: currentSettings.tabSize,
    useSoftTabs: true,
    showPrintMargin: false,
    wrap: currentSettings.wordWrap,
    enableBasicAutocompletion: currentSettings.autoCompletion,
    enableLiveAutocompletion: currentSettings.autoCompletion,
    enableSnippets: true,
    showGutter: currentSettings.lineNumbers,
    foldStyle: currentSettings.codeFolding ? 'markbegin' : 'manual',
    enableMultiselect: true,
    fontSize: currentSettings.fontSize
});
    
    ed.session.setUseWrapMode(true);
    ed.setShowFoldWidgets(true);
    ed.container.style.fontFamily = currentSettings.fontFamily;
    
    // CORRECTED EMMET SETUP
    if (mode === 'ace/mode/html' || mode === 'ace/mode/css') {
        // First enable Emmet
        ed.setOptions({ enableEmmet: true });
        
        // Override Tab command with proper Emmet check
        ed.commands.addCommand({
            name: 'emmetExpandOrIndent',
            bindKey: {win: 'Tab', mac: 'Tab'},
            exec: function(editor) {
                console.log('Tab pressed - checking for Emmet expansion...');
                
                // Get current line and cursor position
                const cursor = editor.getCursorPosition();
                const line = editor.session.getLine(cursor.row);
                const beforeCursor = line.substring(0, cursor.column).trim();
                
                console.log('Text before cursor:', beforeCursor);
                
                // Only try Emmet if there's text that looks like an abbreviation
                if (beforeCursor && !beforeCursor.match(/^\s*$/) && !beforeCursor.endsWith(' ')) {
                    try {
                        // Try to expand with Emmet
                        const emmetModule = ace.require('ace/ext/emmet');
                        if (emmetModule && emmetModule.expandAbbreviation) {
                            const result = emmetModule.expandAbbreviation(editor);
                            if (result) {
                                console.log('Emmet expansion successful!');
                                return;
                            }
                        }
                    } catch(e) {
                        console.log('Emmet expansion error:', e);
                    }
                }
                
                // Fallback to normal indentation
                console.log('No Emmet expansion, using indent');
                editor.indent();
            }
        });
    }
    
    // Your existing commands...
    ed.commands.addCommand({
        name:'run',
        bindKey:{win:'Ctrl-Enter',mac:'Command-Enter'},
        exec(){ runWeb(false); }
    });
    
    ed.commands.addCommand({
        name:'save',
        bindKey:{win:'Ctrl-S',mac:'Command-S'},
        exec(){ showSaveDialog(); } 
    });

    return ed;
}

const ed_html = makeEditor('ed_html','ace/mode/html');
const ed_css  = makeEditor('ed_css','ace/mode/css');
const ed_js   = makeEditor('ed_js','ace/mode/javascript');

// ================== Tabs ==================
const TAB_ORDER = ['html','css','js'];
const wraps   = Object.fromEntries($$('#webEditors .editor-wrap').map(w => [w.dataset.pane, w]));
const editors = { html: ed_html, css: ed_css, js: ed_js };

function activePane(){
    const t = $('#webTabs .tab.active');
    return t ? t.dataset.pane : 'html';
}

function showPane(name){
    TAB_ORDER.forEach(k => { if(wraps[k]) wraps[k].hidden = (k !== name); });
    $$('#webTabs .tab').forEach(t => {
        const on = t.dataset.pane === name;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
    });
    requestAnimationFrame(() => {
        const ed = editors[name];
        if(ed && ed.resize){ ed.resize(true); ed.focus(); }
    });
}

$('#webTabs')?.addEventListener('click', (e)=>{
    const btn = e.target.closest('.tab'); if(!btn) return;
    showPane(btn.dataset.pane);
});
$('#webTabs')?.addEventListener('keydown', (e)=>{
    const idx = TAB_ORDER.indexOf(activePane());
    if(e.key==='ArrowLeft' || e.key==='ArrowRight'){
        const delta = e.key==='ArrowLeft' ? -1 : 1;
        showPane(TAB_ORDER[(idx+delta+TAB_ORDER.length)%TAB_ORDER.length]);
        e.preventDefault();
    }
});
showPane('html');

// ================== Preview ==================
function buildWebSrcdoc(withTests=false){
    const html  = ed_html.getValue();
    const css   = ed_css.getValue();
    const js    = ed_js.getValue();
    const tests = ($('#testArea')?.value || '').trim();

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>${css}</style>
</head>
<body>
${html}
<script>
try{
${js}
${withTests && tests ? `\n/* tests */\n${tests}` : ''}
}catch(e){console.error(e)}
</script>
</body>
</html>`;
}

function runWeb(withTests=false){
    preview.srcdoc = buildWebSrcdoc(withTests);
    log(withTests ? 'Run with tests.' : 'Web Preview Updated.');
}

$('#runWeb')?.addEventListener('click', ()=> runWeb(false));
$('#runTests')?.addEventListener('click', ()=> runWeb(true));
$('#openPreview')?.addEventListener('click', ()=>{
    const src = buildWebSrcdoc(false);
    const w = window.open('about:blank');
    w.document.open();
    w.document.write(src);
    w.document.close();        
});

// ================== Save / Load ==================
function projectJSON(){
    return {
        version: 1,
        kind: 'web-only',
        assignment: $('#assignment')?.value || '',
        test: $('#testArea')?.value || '',
        html: ed_html.getValue(),
        css:  ed_css.getValue(),
        js:   ed_js.getValue()
    };
}

function loadProject(obj){
    try{
        if($('#assignment')) $('#assignment').value = obj.assignment || '';
        if($('#testArea'))   $('#testArea').value   = obj.test || '';
        ed_html.setValue(obj.html || '', -1);
        ed_css.setValue(obj.css   || '', -1);
        ed_js.setValue(obj.js     || '', -1);
        log('Project loaded.');
    }catch(e){ log('Unable to load project: '+e, 'error'); }
}

function setDefaultContent(){
    ed_html.setValue(`<!-- Simple Welcome -->
<section style="text-align:center;margin:40px auto;max-width:400px">
  <h1>Welcome!</h1>
  <p>Try editing this simple example.</p>
  <button id="btn">Click me</button>
</section>`, -1);

    ed_css.setValue(`body { font-family: system-ui; background: #f5f5f5; margin: 0; padding: 0; }
h1 { color: #333; }
#btn { padding: 0.5rem 1rem; border: none; border-radius: 6px; background: #4f46e5; color: #fff; cursor: pointer; }
#btn:hover { background: #4338ca; }`, -1);

    ed_js.setValue(`document.getElementById('btn').addEventListener('click', () => alert('Hello!'));
console.log('JS is working!');`, -1);
}

// Show save dialog instead of directly saving
function showSaveDialog() {
    const modal = document.getElementById('saveModal');
    modal.classList.add('active');
}

function closeSaveDialog() {
    const modal = document.getElementById('saveModal');
    modal.classList.remove('active');
}

function exportProject() {
    const selectedFormat = document.querySelector('input[name="saveFormat"]:checked').value;
    
    if (selectedFormat === 'json') {
        saveAsJSON();
    } else if (selectedFormat === 'zip') {
        saveAsZIP();
    }
    
    closeSaveDialog();
}

// Renamed version of your original function
function saveAsJSON(){
    try{
        const data = JSON.stringify(projectJSON(), null, 2);
        localStorage.setItem(STORAGE_KEY, data);
        const blob = new Blob([data], {type:'application/json'});
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'web-code-online-editor.json';
        a.click();
        log('Saved as JSON file.');
    }catch(e){ log('Unable to save: '+e, 'error'); }
}

$('#saveBtn')?.addEventListener('click', showSaveDialog);
$('#loadBtn')?.addEventListener('click', showLoadDialog);
// Update file input handlers
$('#openFile')?.addEventListener('change', async (e)=>{
    const f = e.target.files?.[0]; if(!f) return;
    try{ 
        const obj = JSON.parse(await f.text()); 
        loadProject(obj); 
    }
    catch(err){ log('Invalid JSON project file', 'error'); }
});

$('#openZip')?.addEventListener('change', (e)=>{
    const f = e.target.files?.[0]; if(!f) return;
    loadFromZIP(f);
});

$('#openIndividual')?.addEventListener('change', (e)=>{
    const files = e.target.files; if(!files.length) return;
    loadIndividualFiles(files);
});

// ZIP export function
function saveAsZIP(){
    try{
        const zip = new JSZip();
        
        // Add the main files
        zip.file("index.html", buildHTMLFile());
        zip.file("style.css", ed_css.getValue() || "/* Add your CSS styles here */");
        zip.file("script.js", ed_js.getValue() || "// Add your JavaScript code here");
        
        // Add assignment info if it exists
        const assignment = $('#assignment')?.value?.trim();
        const tests = $('#testArea')?.value?.trim();
        
        if (assignment || tests) {
            let readme = "# Project Information\n\n";
            if (assignment) {
                readme += "## Assignment:\n" + assignment + "\n\n";
            }
            if (tests) {
                readme += "## Tests:\n```javascript\n" + tests + "\n```\n";
            }
            zip.file("README.md", readme);
        }
        
        // Generate and download ZIP
        zip.generateAsync({type:"blob"}).then(function(content) {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(content);
            a.download = 'web-project.zip';
            a.click();
            URL.revokeObjectURL(a.href);
            log('Exported as ZIP archive with separate files.');
        });
        
    }catch(e){ 
        log('Unable to create ZIP: '+e, 'error'); 
    }
}

// Helper function to build proper HTML file
function buildHTMLFile() {
    const htmlContent = ed_html.getValue() || "<h1>Hello World!</h1>";
    
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Web Project</title>
    <link rel="stylesheet" href="style.css">
</head>
<body>
${htmlContent}
    <script src="script.js"></script>
</body>
</html>`;
}

// ================== Warn on Refresh ==================
window.addEventListener('beforeunload', (e)=>{
    const hasContent =
        ($('#assignment')?.value || '').trim() ||
        ($('#testArea')?.value || '').trim() ||
        ed_html.getValue().trim() ||
        ed_css.getValue().trim() ||
        ed_js.getValue().trim();
    if(hasContent){
        const message = "Warning: Your current code will be lost if you leave or refresh the page.";
        e.returnValue = message;
        return message;
    }
});

// ================== Initial Load ==================
window.addEventListener('DOMContentLoaded', ()=>{
    // Always load default content first
    loadSettings();
    setDefaultContent();

    setTimeout(() => {
        applySettings();
        log('Settings loaded and applied.');
    }, 200);
    
    log('Default code loaded — ready to edit.');

    // Only restore previous project if valid JSON exists
    const cached = localStorage.getItem(STORAGE_KEY);
    if(cached && cached.trim() !== ''){
        try{
            const obj = JSON.parse(cached);
            const restore = confirm("A saved project exists. Do you want to load it? (Click Cancel to keep default code)");
            if(restore){
                loadProject(obj);
            }
        }catch(e){
            // Invalid JSON, ignore it and keep defaults
            log('Saved project data is invalid. Using default code.', 'warn');
        }
    }
});

// ================== Modal Handlers ==================
// ================== Modal Handlers ==================
document.addEventListener('DOMContentLoaded', () => {
    // Handle format option selection
    setTimeout(() => { // Small delay to ensure modal exists
        // Save dialog handlers
        document.querySelectorAll('#saveModal .format-option').forEach(option => {
            option.addEventListener('click', () => {
                document.querySelectorAll('#saveModal .format-option').forEach(opt => {
                    opt.classList.remove('selected');
                });
                option.classList.add('selected');
                option.querySelector('input[type="radio"]').checked = true;
            });
        });

        // Load dialog handlers (NEW)
        document.querySelectorAll('#loadModal .format-option').forEach(option => {
            option.addEventListener('click', () => {
                document.querySelectorAll('#loadModal .format-option').forEach(opt => {
                    opt.classList.remove('selected');
                });
                option.classList.add('selected');
                option.querySelector('input[type="radio"]').checked = true;
            });
        });

        // Close modals when clicking overlay
        document.getElementById('saveModal')?.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal-overlay')) {
                closeSaveDialog();
            }
        });

        document.getElementById('loadModal')?.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal-overlay')) {
                closeLoadDialog();
            }
        });
    }, 100);

    // Close modals on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeSaveDialog();
            closeLoadDialog();
        }
    });
});

// ================== Load Dialog Functions ==================
function showLoadDialog() {
    const modal = document.getElementById('loadModal');
    modal.classList.add('active');
}

function closeLoadDialog() {
    const modal = document.getElementById('loadModal');
    modal.classList.remove('active');
}

function startImport() {
    const selectedFormat = document.querySelector('input[name="loadFormat"]:checked').value;
    
    if (selectedFormat === 'json') {
        $('#openFile').click();
    } else if (selectedFormat === 'zip') {
        $('#openZip').click();
    } else if (selectedFormat === 'individual') {
        $('#openIndividual').click();
    }
    
    closeLoadDialog();
}

// ZIP import function
function loadFromZIP(file) {
    JSZip.loadAsync(file).then(function(zip) {
        let htmlContent = '';
        let cssContent = '';
        let jsContent = '';
        
        // Look for common file patterns
        const promises = [];
        
        zip.forEach((relativePath, zipEntry) => {
            if (zipEntry.dir) return; // Skip directories
            
            const fileName = relativePath.toLowerCase();
            
            if (fileName.endsWith('.html') || fileName === 'index.htm') {
                promises.push(
                    zipEntry.async('string').then(content => {
                        htmlContent = extractBodyContent(content);
                    })
                );
            } else if (fileName.endsWith('.css') || fileName === 'style.css' || fileName === 'styles.css') {
                promises.push(
                    zipEntry.async('string').then(content => {
                        cssContent = content;
                    })
                );
            } else if (fileName.endsWith('.js') || fileName === 'script.js' || fileName === 'main.js' || fileName === 'app.js') {
                promises.push(
                    zipEntry.async('string').then(content => {
                        jsContent = content;
                    })
                );
            }
        });
        
        Promise.all(promises).then(() => {
            // Load content into editors
            if (htmlContent) ed_html.setValue(htmlContent, -1);
            if (cssContent) ed_css.setValue(cssContent, -1);
            if (jsContent) ed_js.setValue(jsContent, -1);
            
            log(`ZIP imported: ${htmlContent ? 'HTML' : ''}${cssContent ? ' CSS' : ''}${jsContent ? ' JS' : ''}`);
        });
        
    }).catch(err => {
        log('Error reading ZIP file: ' + err.message, 'error');
    });
}

// Extract content from HTML body (remove head, html tags)
function extractBodyContent(htmlString) {
    const bodyMatch = htmlString.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    if (bodyMatch) {
        return bodyMatch[1].trim();
    }
    
    // If no body tag, return the content without html/head tags
    let content = htmlString.replace(/<html[^>]*>/gi, '');
    content = content.replace(/<\/html>/gi, '');
    content = content.replace(/<head[\s\S]*?<\/head>/gi, '');
    content = content.replace(/<!DOCTYPE[^>]*>/gi, '');
    
    return content.trim();
}

// Load individual files
function loadIndividualFiles(files) {
    Array.from(files).forEach(file => {
        const fileName = file.name.toLowerCase();
        const reader = new FileReader();
        
        reader.onload = function(e) {
            const content = e.target.result;
            
            if (fileName.endsWith('.html')) {
                ed_html.setValue(extractBodyContent(content), -1);
                log('HTML file loaded: ' + file.name);
            } else if (fileName.endsWith('.css')) {
                ed_css.setValue(content, -1);
                log('CSS file loaded: ' + file.name);
            } else if (fileName.endsWith('.js')) {
                ed_js.setValue(content, -1);
                log('JS file loaded: ' + file.name);
            }
        };
        
        reader.readAsText(file);
    });
}

// ================== Settings Management ==================
function loadSettings() {
    try {
        const saved = localStorage.getItem(SETTINGS_KEY);
        if (saved) {
            currentSettings = { ...defaultSettings, ...JSON.parse(saved) };
        }
    } catch (e) {
        console.warn('Failed to load settings:', e);
    }
}

function saveSettings() {
    try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(currentSettings));
    } catch (e) {
        console.warn('Failed to save settings:', e);
    }
}

function applySettings() {
    // Apply to all editors
    [ed_html, ed_css, ed_js].forEach(editor => {
        editor.setTheme(`ace/theme/${currentSettings.theme}`);
        editor.setFontSize(currentSettings.fontSize);
        editor.container.style.fontFamily = currentSettings.fontFamily;
        editor.setOption('showGutter', currentSettings.lineNumbers);
        editor.session.setUseWrapMode(currentSettings.wordWrap);
        editor.session.setTabSize(currentSettings.tabSize);
    });
    
    // Apply layout - FIXED
    const main = document.querySelector('main');
    
    // Update grid template based on visible panels
    let leftCol, rightCol;
    switch (currentSettings.panelSize) {
        case 'small':
            leftCol = '200px';
            rightCol = '250px';
            break;
        case 'large':
            leftCol = '350px';
            rightCol = '450px';
            break;
        default:
            leftCol = '280px';
            rightCol = '360px';
    }
    
    let gridColumns = [];
    if (currentSettings.showLeftPanel) gridColumns.push(leftCol);
    gridColumns.push('1fr');
    if (currentSettings.showRightPanel) gridColumns.push(rightCol);
    
    main.style.gridTemplateColumns = gridColumns.join(' ');
    
    // Hide/show panels by changing display
    const leftPanel = main.querySelector('aside:first-child');
    const rightPanel = main.querySelector('aside:last-child');
    
    leftPanel.style.display = currentSettings.showLeftPanel ? 'flex' : 'none';
    rightPanel.style.display = currentSettings.showRightPanel ? 'flex' : 'none';
    
    // Resize editors after layout change
    setTimeout(() => {
        [ed_html, ed_css, ed_js].forEach(editor => {
            if (editor.resize) editor.resize(true);
        });
    }, 100);
}

function updateSettingsUI() {
    document.getElementById('editorTheme').value = currentSettings.theme;
    document.getElementById('fontSize').value = currentSettings.fontSize;
    document.getElementById('fontSizeValue').textContent = currentSettings.fontSize + 'px';
    document.getElementById('fontFamily').value = currentSettings.fontFamily;
    document.getElementById('lineNumbers').checked = currentSettings.lineNumbers;
    document.getElementById('wordWrap').checked = currentSettings.wordWrap;
    document.getElementById('tabSize').value = currentSettings.tabSize;
    document.getElementById('showLeftPanel').checked = currentSettings.showLeftPanel;
    document.getElementById('showRightPanel').checked = currentSettings.showRightPanel;
    document.getElementById('panelSize').value = currentSettings.panelSize;
}

// Settings panel controls
document.getElementById('settingsBtn')?.addEventListener('click', () => {
    const panel = document.getElementById('settingsPanel');
    panel.classList.add('active');
    updateSettingsUI();
});

document.getElementById('closeSettings')?.addEventListener('click', () => {
    document.getElementById('settingsPanel').classList.remove('active');
});

// Close on Escape key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        document.getElementById('settingsPanel')?.classList.remove('active');
    }
});

// Tab switching
document.querySelectorAll('.settings-tab').forEach(tab => {
    tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        
        document.querySelectorAll('.settings-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        
        document.querySelectorAll('.settings-tab-content').forEach(c => c.classList.remove('active'));
        document.querySelector(`[data-content="${target}"]`).classList.add('active');
    });
});

// Live settings updates
document.getElementById('editorTheme')?.addEventListener('change', (e) => {
    currentSettings.theme = e.target.value;
    applySettings();
    saveSettings();
});

document.getElementById('fontSize')?.addEventListener('input', (e) => {
    currentSettings.fontSize = parseInt(e.target.value);
    document.getElementById('fontSizeValue').textContent = e.target.value + 'px';
    applySettings();
    saveSettings();
});

document.getElementById('fontFamily')?.addEventListener('change', (e) => {
    currentSettings.fontFamily = e.target.value;
    applySettings();
    saveSettings();
});

['lineNumbers', 'wordWrap', 'showLeftPanel', 'showRightPanel'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', (e) => {
        currentSettings[id] = e.target.checked;
        applySettings();
        saveSettings();
    });
});

['tabSize', 'panelSize'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', (e) => {
        currentSettings[id] = e.target.value;
        applySettings();
        saveSettings();
    });
});