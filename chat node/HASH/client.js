const io = require("socket.io-client");
const readline = require("readline");
const crypto = require("crypto");

const socket = io("http://localhost:3000");

// Fungsi utilitas untuk menghitung SHA-256
function calculateHash(data) {
    if (typeof data !== 'string') return ''; 
    return crypto.createHash('sha256').update(data).digest('hex');
}

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: "> ",
});

let username = "";

socket.on("connect", () => {
    console.log("Connected to the server");

    rl.question("Enter your username: ", (input) => {
        username = input;
        console.log(`Welcome, ${username} to the chat`);
        rl.prompt();

        rl.on("line", (message) => {
            if (message.trim()) {
                // Hitung Hash sebelum dikirim
                const cleanMessage = message.trim();
                const originalHash = calculateHash(cleanMessage);

                socket.emit("message", {
                    username,
                    message: cleanMessage,
                    originalHash // Kirim hash asli
                });
            }
            rl.prompt();
        });
    });
});

socket.on("message", (data) => {
    const { username: senderUsername, message: senderMessage, originalHash } = data;

    // Abaikan jika pesan tidak membawa hash
    if (!originalHash) {
        if (senderUsername !== username) {
             console.log(`${senderUsername}: ${senderMessage} (unverified)`);
        }
        return;
    }

    // Verifikasi Integritas Pesan
    const receivedHash = calculateHash(senderMessage);
    const integrityCompromised = (receivedHash !== originalHash);

    if (senderUsername === username) {
        // --- KASUS 1: PESAN DIRI SENDIRI (ECHO) ---
        if (integrityCompromised) {
            // Peringatan bahwa pesan saya sendiri dimanipulasi oleh server
            console.log(`\n🚨 WARNING: Your message was altered by the server!`);
            console.log(`   Sent: (Hash: ${originalHash})`);
            console.log(`   Received: ${senderMessage} (Hash: ${receivedHash})`);
        }
        // Dalam kedua kasus (utuh atau diubah), kita sudah melihatnya, jadi ABAIKAN
        return;

    } else {
        // --- KASUS 2: PESAN DARI PENGGUNA LAIN ---
        if (integrityCompromised) {
            // Peringatan bahwa pesan pengguna lain telah dimanipulasi
            console.log(`\n🚨 WARNING: Message from ${senderUsername} may be compromised!`);
            console.log(`   Data integrity failed. Received Text: ${senderMessage}`);
        } else {
            // Tampilkan pesan utuh dari pengguna lain
            console.log(`${senderUsername}: ${senderMessage}`);
        }
    }
    
    rl.prompt();
});

socket.on("disconnect", () => {
    console.log("Server disconnected, Exiting...");
    rl.close();
    process.exit(0);
});

rl.on("SIGINT", () => {
    console.log("\nExiting...");
    socket.disconnect();
    rl.close();
    process.exit(0);
});