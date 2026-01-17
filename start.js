const { fork } = require('child_process');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const speakeasy = require('speakeasy');

// 🔐 CONFIGURATION (SETTINGS)
const CONFIG = {
    GATEKEEPER_URL: Buffer.from("aHR0cHM6Ly9jaXBoZXItbWQudmVyY2VsLmFwcC9hcGkvZmV0Y2g=", 'base64').toString('utf-8'),
    
    SECRET_KEY: "sh4lu_z", 
    
    STATIC_FILES: ['app.py', 'math_solver.py', 'watermark.py', 'version.txt'],
    
    CORE_FILE: 'bot_core.js' 
};

// 🤖 MODE SWITCHER (MANAGER vs WORKER)

if (process.env.GHOST_ROLE === 'WORKER') {
    startWorkerMode();
} else {
    startManagerMode();
}

// 🏭 1. MANAGER MODE (THE BOSS)
async function startManagerMode() {
    console.log("🕴️ GHOST MANAGER STARTED (PID: " + process.pid + ")");
    
    let worker = null;
    let botCode = null;

    function getOTP() {
        return speakeasy.totp({
            secret: CONFIG.SECRET_KEY,
            encoding: 'ascii'
        });
    }

    async function fetchSystem() {
        console.log("☁️ Connecting to Ghost Server...");
        const otp = getOTP();
        
        try {
            for (const file of CONFIG.STATIC_FILES) {
                // if (file === 'config.js' && fs.existsSync(file)) continue;

                console.log(`⬇️ Syncing Static: ${file}...`);
                const res = await axios.get(`${CONFIG.GATEKEEPER_URL}?file=${file}&otp=${otp}`, { responseType: 'arraybuffer' });
                fs.writeFileSync(file, res.data);
            }

            console.log(`🧠 Fetching Memory Core (${CONFIG.CORE_FILE})...`);
            const coreRes = await axios.get(`${CONFIG.GATEKEEPER_URL}?file=${CONFIG.CORE_FILE}&otp=${otp}`);
            
            botCode = coreRes.data; 
            console.log("✅ Core Logic Loaded to RAM.");
            return true;

        } catch (e) {
            console.error("❌ Download Error:", e.message);
            return false;
        }
    }

    function spawnWorker() {
        if (!botCode) return;

        console.log("🚀 Spawning Ghost Worker...");
        
        worker = fork(__filename, [], {
            env: { 
                ...process.env, 
                GHOST_ROLE: 'WORKER',
                GHOST_AUTH: "AUTHORIZED_BY_CIPHER_MD" 
            }
        });

        worker.on('message', (msg) => {
            if (msg === 'READY_FOR_CODE') {
                worker.send({ type: 'INJECT_CODE', code: botCode });
            }
        });

        worker.on('exit', (code) => {
            console.log(`⚠️ Worker died (Code: ${code}). Restarting sequence...`);
            worker = null;
            setTimeout(() => runLifecycle(), 3000);
        });
    }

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
                    
                    if (worker) {
                        console.log("🔫 Sending Kill Signal to Worker...");
                        worker.send({ type: 'UPDATE_ALERT' }); 
                    }
                    
                    await fetchSystem();
                    
                }
            } catch (e) {
                // console.log("Update check failed (Silent)");
            }
        }, 60 * 1000 * 30);
    }

    // E. Main Lifecycle
    async function runLifecycle() {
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

// 👷 2. WORKER MODE (THE BOT) - RUNS IN RAM
function startWorkerMode() {
    // console.log("👻 Ghost Worker is waiting for brain...");

    if (process.send) process.send('READY_FOR_CODE');

    process.on('message', (msg) => {
        if (msg.type === 'INJECT_CODE') {
            const ghostCode = msg.code;
            
            try {
                const context = {
                    require: require,
                    module: module,
                    exports: module.exports,
                    __dirname: __dirname,
                    __filename: __filename,
                    process: process,
                    console: console,
                    Buffer: Buffer,
                    setTimeout: setTimeout,
                    setInterval: setInterval,
                    clearTimeout: clearTimeout,
                    clearInterval: clearInterval,
                    global: global
                };

                vm.createContext(context);
                vm.runInContext(ghostCode, context);
                
                console.log("✅ Ghost Protocol Active. Bot is Online.");

            } catch (e) {
                console.error("❌ VM Execution Error:", e);
                process.exit(1);
            }
        }
        
        if (msg.type === 'UPDATE_ALERT') {
            process.emit('message', msg); 
        }
    });
}
