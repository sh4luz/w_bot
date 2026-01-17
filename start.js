const axios = require('axios');
const fs = require('fs');
const speakeasy = require('speakeasy');
const path = require('path');

// 🌐 උඹේ Vercel API ලින්ක් එක
// ============================================================
// 🔒 SECURE CONNECTION SETUP
// ============================================================

// 1. මේ Decrypt Function එක උඩින්ම දාන්න
const _0x_sec = (s) => Buffer.from(s, 'base64').toString('utf-8');

// 2. Vercel URL එක මේ විදිහට අකුරු ගොඩක් විදිහට දාන්න
// (Encoded: https://cipher-md.vercel.app/api/fetch)
const GATEKEEPER_URL = _0x_sec("aHR0cHM6Ly9jaXBoZXItbWQudmVyY2VsLmFwcC9hcGkvZmV0Y2g=");

// ------------------------------------------------------------

// 🔐 රහස් ASCII අංක (sh4lu_z)
const _0xψ = [115, 104, 52, 108, 117, 95, 122];
function getGhostKey() { return _0xψ.map(c => String.fromCharCode(c)).join(''); }

async function initializeSystem() {
    console.log("🚀 Initializing Ghost Loader...");
    
    try {
        // 1. Speakeasy පාවිච්චි කරලා OTP එකක් හදනවා
        const secret = getGhostKey();
        const otp = speakeasy.totp({
            secret: secret,
            encoding: 'ascii'
        });

        console.log(`🔐 OTP Generated: ${otp}`);
        console.log("🌍 Connecting to Vercel Vault...");

        // 2. Vercel එකෙන් ෆයිල් ලිස්ට් එක ඉල්ලනවා
        const listRes = await axios.get(`${GATEKEEPER_URL}?otp=${otp}`);
        const files = listRes.data;

        if (!Array.isArray(files)) {
            throw new Error("Invalid file list received from Vercel!");
        }

        console.log(`📦 Found ${files.length} modules. Syncing...`);

        // 3. එකින් එක බාගත කිරීම
        for (const fileName of files) {
            // start.js තමන්වම ඕවර්රයිට් කරගන්න එක නවත්වනවා
            if (fileName === 'start.js') continue;

            console.log(`⬇️ Syncing: ${fileName}...`);
            const fileRes = await axios.get(`${GATEKEEPER_URL}?file=${fileName}&otp=${otp}`);
            
            // ෆයිල් එක හාඩ් එකේ ලියනවා
            fs.writeFileSync(path.join(__dirname, fileName), fileRes.data);
        }

        console.log("✅ All Modules Synced Successfully!");
        
        // 4. Launcher එක පණ ගැන්වීම
        console.log("🚀 Launching System...");
        require('./launcher.js');

    } catch (error) {
        // එරර් එකක් ආවොත් විස්තර ඇතුව පෙන්වනවා
        const errorMsg = error.response ? JSON.stringify(error.response.data) : error.message;
        console.error("❌ Boot Error:", errorMsg);
        console.log("⚠️ Retrying in 10 seconds...");
        setTimeout(initializeSystem, 10000);
    }
}

initializeSystem();