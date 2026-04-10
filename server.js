// server.js - Сервер для трекера посетителей NFT
const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Хранилище активных посетителей
let activeVisitors = new Map();

// Раздаём статические файлы из папки public
app.use(express.static(path.join(__dirname, 'public')));

// API для получения геоданных по IP
app.get('/api/geo/:ip', async (req, res) => {
    try {
        const response = await fetch(`http://ip-api.com/json/${req.params.ip}`);
        const data = await response.json();
        res.json(data);
    } catch (error) {
        res.json({ status: 'fail', message: 'Geo data not available' });
    }
});

// WebSocket обработка
wss.on('connection', (ws, req) => {
    // Получаем IP клиента
    const clientIp = req.headers['x-forwarded-for']?.split(',')[0] || 
                     req.socket.remoteAddress || 
                     'unknown';
    
    console.log(`🔌 Новое подключение: ${clientIp}`);
    
    ws.on('message', async (message) => {
        try {
            const data = JSON.parse(message);
            
            if (data.type === 'register') {
                // Сохраняем информацию о посетителе
                activeVisitors.set(ws, {
                    ip: clientIp,
                    device: data.device,
                    os: data.os,
                    browser: data.browser,
                    screen: data.screen,
                    joinedAt: Date.now()
                });
                
                console.log(`📝 Зарегистрирован: ${clientIp} (${data.device}, ${data.os})`);
                
                // Отправляем обновлённую статистику всем
                broadcastStats();
            }
            
            if (data.type === 'ping') {
                ws.send(JSON.stringify({ type: 'pong' }));
            }
        } catch (e) {
            console.error('Ошибка обработки сообщения:', e);
        }
    });
    
    ws.on('close', () => {
        console.log(`🔌 Отключение: ${clientIp}`);
        activeVisitors.delete(ws);
        broadcastStats();
    });
});

function broadcastStats() {
    const visitors = Array.from(activeVisitors.values());
    const stats = {
        type: 'stats',
        total: visitors.length,
        timestamp: Date.now(),
        visitors: visitors.map(v => ({
            ip: v.ip,
            device: v.device,
            os: v.os,
            browser: v.browser,
            screen: v.screen,
            time: new Date(v.joinedAt).toLocaleTimeString('ru-RU')
        }))
    };
    
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(stats));
        }
    });
}

// Отправляем статистику всем клиентам каждые 2 секунды
setInterval(broadcastStats, 2000);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`
    ╔════════════════════════════════════════╗
    ║   🦣 NFT Worker Tracker запущен!       ║
    ╠════════════════════════════════════════╣
    ║   Локальный адрес: http://localhost:${PORT}   ║
    ║   Для остановки нажмите Ctrl+C         ║
    ╚════════════════════════════════════════╝
    `);
});