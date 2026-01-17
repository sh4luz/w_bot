const { fork } = require('child_process');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const speakeasy = require('speakeasy');

// ============================================================
// 🔐 CONFIGURATION (SETTINGS)
// ============================================================
const CONFIG = {
    // 1. උඹේ Vercel/GitHub URL එක (Encoded)
    GATEKEEPER_URL: Buffer.from("aHR0cHM6Ly9jaXBoZXItbWQudmVyY2VsLmFwcC9hcGkvZmV0Y2g=", 'base64').toString('utf-8'),
    
    // 2. OTP රහස් වචනය (Speakeasy Secret) - මේක උඹේ සර්වර් එකේ එකට සමාන වෙන්න ඕනේ
    SECRET_KEY: "sh4lu_z", 
    
    // 3. ඩවුන්ලෝඩ් කරන්න ඕන Python ෆයිල් ටික (මේවා Disk එකට සේව් වෙනවා)
    STATIC_FILES: ['app.py', 'math_solver.py', 'watermark.py', 'version.txt'],
    
    // 4. බොට්ගේ මොළය (මේක RAM එකට විතරයි)
    CORE_FILE: 'bot_core.js' 
};

// ============================================================
// 🤖 MODE SWITCHER (MANAGER vs WORKER)
// ============================================================
// අපි මේ ෆයිල් එකම දෙපාරක් රන් කරනවා. 
// පලවෙනි පාර "MANAGER" විදිහට. දෙවෙනි පාර "WORKER" විදිහට.

if (process.env.GHOST_ROLE === 'WORKER') {
    startWorkerMode(); // බොට් රන් වෙන තැන
} else {
    startManagerMode(); // අප්ඩේට් සහ පාලනය කරන තැන
}

// ============================================================
// 🏭 1. MANAGER MODE (THE BOSS)
// ============================================================
async function startManagerMode() {
    console.log("🕴️ GHOST MANAGER STARTED (PID: " + process.pid + ")");
    
    let worker = null;
    let botCode = null;

    // A. OTP උත්පාදනය
    function getOTP() {
        return speakeasy.totp({
            secret: CONFIG.SECRET_KEY,
            encoding: 'ascii'
        });
    }

    // B. අලුත් කෝඩ් එක බාගැනීම (Download)
    async function fetchSystem() {
        console.log("☁️ Connecting to Ghost Server...");
        const otp = getOTP();
        
        try {
            // 1. Python & Config ෆයිල් ටික බාගෙන Disk එකට ලියනවා
            for (const file of CONFIG.STATIC_FILES) {
                // Config එක දැනටමත් තියෙනවා නම් අතාරින්න (Settings නැති වෙයි කියලා බය නම්)
                // if (file === 'config.js' && fs.existsSync(file)) continue;

                console.log(`⬇️ Syncing Static: ${file}...`);
                const res = await axios.get(`${CONFIG.GATEKEEPER_URL}?file=${file}&otp=${otp}`, { responseType: 'arraybuffer' });
                fs.writeFileSync(file, res.data);
            }

            // 2. Bot Core එක බාගන්නවා (හැබැයි Disk එකට ලියන්නේ නෑ!)
            console.log(`🧠 Fetching Memory Core (${CONFIG.CORE_FILE})...`);
            const coreRes = await axios.get(`${CONFIG.GATEKEEPER_URL}?file=${CONFIG.CORE_FILE}&otp=${otp}`);
            
            // මේක String එකක් විදිහට RAM එකේ තියාගන්නවා
            botCode = coreRes.data; 
            console.log("✅ Core Logic Loaded to RAM.");
            return true;

        } catch (e) {
            console.error("❌ Download Error:", e.message);
            return false;
        }
    }

    // C. බොට්ව පණගැන්වීම (Launch Worker)
    function spawnWorker() {
        if (!botCode) return;

        console.log("🚀 Spawning Ghost Worker...");
        
        // මේ ෆයිල් එකම ආයේ රන් කරනවා, හැබැයි 'WORKER' ලේබල් එක ගහලා
        worker = fork(__filename, [], {
            env: { 
                ...process.env, 
                GHOST_ROLE: 'WORKER',
                // 🔥 මේක තමයි index.js එකේ antiTheftGuard බලන පාස්වර්ඩ් එක
                GHOST_AUTH: "AUTHORIZED_BY_CIPHER_MD" 
            }
        });

        // Worker එක පටන් ගත්ත ගමන්, අපි එයාට අර RAM එකේ තියෙන කෝඩ් එක යවනවා
        worker.on('message', (msg) => {
            if (msg === 'READY_FOR_CODE') {
                worker.send({ type: 'INJECT_CODE', code: botCode });
            }
        });

        // Worker මැරුණොත්? (Crash or Update)
        worker.on('exit', (code) => {
            console.log(`⚠️ Worker died (Code: ${code}). Restarting sequence...`);
            worker = null;
            // පොඩි වෙලාවක් ඉඳලා ආයේ මුල ඉඳන් පටන් ගන්නවා
            setTimeout(() => runLifecycle(), 3000);
        });
    }

    // D. අප්ඩේට් චෙක් කිරීමේ Loop එක
    async function updateLoop() {
        setInterval(async () => {
            try {
                // Version Check
                const otp = getOTP();
                const remoteVerRes = await axios.get(`${CONFIG.GATEKEEPER_URL}?file=version.txt&otp=${otp}`);
                const remoteVer = remoteVerRes.data.trim();
                
                let localVer = "0.0.0";
                if (fs.existsSync('version.txt')) {
                    localVer = fs.readFileSync('version.txt', 'utf8').trim();
                }

                if (remoteVer !== localVer) {
                    console.log(`🆕 Update Detected: v${localVer} -> v${remoteVer}`);
                    
                    // 1. බොට්ට සිග්නල් එකක් යවනවා "මැරෙන්න" කියලා
                    if (worker) {
                        console.log("🔫 Sending Kill Signal to Worker...");
                        // index.js එකේ අපි හදපු Listener එක මේක අල්ලගන්නවා
                        worker.send({ type: 'UPDATE_ALERT' }); 
                    }
                    
                    // 2. අලුත් ෆයිල් ටික බාගන්නවා (Worker මැරෙනකම් Manager බානවා)
                    await fetchSystem();
                    
                    // සටහන: Worker මැරුණම 'exit' event එක නිසා ඉබේම අලුත් කෝඩ් එකෙන් පණගැන්වෙයි.
                }
            } catch (e) {
                // console.log("Update check failed (Silent)");
            }
        }, 60 * 1000 * 30); // හැම විනාඩි 30කට වරක්
    }

    // E. Main Lifecycle
    async function runLifecycle() {
        // කෝඩ් එක නැත්නම් (හෝ අප්ඩේට් වෙලා නම්) බාගන්නවා
        if (!botCode) {
            const success = await fetchSystem();
            if (!success) {
                console.log("❌ Fatal: Could not fetch system. Retrying in 10s...");
                return setTimeout(runLifecycle, 10000);
            }
        }
        spawnWorker();
    }

    // Start Everything
    await runLifecycle();
    updateLoop();
}

// ============================================================
// 👷 2. WORKER MODE (THE BOT) - RUNS IN RAM
// ============================================================
function startWorkerMode() {
    // console.log("👻 Ghost Worker is waiting for brain...");

    // 1. Manager ට කියනවා "මම ලෑස්තියි, කෝඩ් එක එවපන්" කියලා
    if (process.send) process.send('READY_FOR_CODE');

    // 2. Manager ගෙන් කෝඩ් එක ආවම රන් කරනවා
    process.on('message', (msg) => {
        if (msg.type === 'INJECT_CODE') {
            const ghostCode = msg.code;
            
            try {
                // 🔥 VM Context එක හදනවා (මේක තමයි පාලම)
                // බොට් ඇතුලේ ඉඳන් එළියට කතා කරන්න ඕන දේවල් මෙතන දෙනවා
                const context = {
                    require: require,       // Node Modules පාවිච්චි කරන්න දෙනවා
                    module: module,
                    exports: module.exports,
                    __dirname: __dirname,   // ෆෝල්ඩර් පාත් එක
                    __filename: __filename,
                    process: process,       // Process එක (Exit කරන්න ඕන නිසා)
                    console: console,       // Console Log පේන්න
                    Buffer: Buffer,
                    setTimeout: setTimeout,
                    setInterval: setInterval,
                    clearTimeout: clearTimeout,
                    clearInterval: clearInterval,
                    global: global
                };

                // VM එක ඇතුලට බලතල දීලා කෝඩ් එක රන් කරනවා
                vm.createContext(context);
                vm.runInContext(ghostCode, context);
                
                console.log("✅ Ghost Protocol Active. Bot is Online.");

            } catch (e) {
                console.error("❌ VM Execution Error:", e);
                process.exit(1); // අවුලක් ගියොත් මැරෙනවා (Manager ආයේ පණගන්වයි)
            }
        }
        
        // 3. Manager ගෙන් UPDATE_ALERT ආවොත්, ඒක index.js එකේ event listener එකට පාස් කරනවා
        if (msg.type === 'UPDATE_ALERT') {
            // index.js එකේ process.on('message') එකට යවනවා
            process.emit('message', msg); 
        }
    });
}
