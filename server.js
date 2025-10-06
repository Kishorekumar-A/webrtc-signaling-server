const WebSocket = require('ws');

// Simple map to store active connections (e.g., based on a room ID)
const rooms = {}; // Example: { '9345': [ws1, ws2], 'other_room': [ws3] }

const wss = new WebSocket.Server({ port: 8080 }); // Server will listen on port 8080

console.log('Signaling server started on ws://localhost:8080');

wss.on('connection', ws => {
    console.log('Client connected');

    // Handle messages from clients
    ws.on('message', message => {
        const data = JSON.parse(message);
        console.log('Received message:', data.type);

        switch (data.type) {
            case 'join':
                const roomId = data.roomId;
                if (!rooms[roomId]) {
                    rooms[roomId] = [];
                }
                // If room already has 2 people, don't allow more for this simple example
                if (rooms[roomId].length >= 2) {
                    ws.send(JSON.stringify({ type: 'error', message: 'Room is full' }));
                    ws.close();
                    return;
                }
                rooms[roomId].push(ws);
                ws.roomId = roomId; // Store roomId on the WebSocket object for later use
                console.log(`Client joined room: ${roomId}. Total clients in room: ${rooms[roomId].length}`);

                // If this is the second client to join, let both know the room is ready
                if (rooms[roomId].length === 2) {
                    rooms[roomId].forEach(client => {
                        if (client !== ws && client.readyState === WebSocket.OPEN) {
                             // Tell the other client that a peer has joined
                            client.send(JSON.stringify({ type: 'peer_joined', message: 'A peer has joined the room.' }));
                        }
                    });
                     // Also notify the newly joined client
                    ws.send(JSON.stringify({ type: 'room_ready', message: 'You are the second peer, room is ready.' }));
                }
                break;

            case 'offer':
            case 'answer':
            case 'candidate':
                // Relay these messages to the other peer in the same room
                const targetRoomId = ws.roomId;
                if (rooms[targetRoomId]) {
                    rooms[targetRoomId].forEach(client => {
                        if (client !== ws && client.readyState === WebSocket.OPEN) {
                            client.send(JSON.stringify(data)); // Send the message to the other client
                            console.log(`Relayed ${data.type} from ${ws.roomId} to peer.`);
                        }
                    });
                }
                break;

            default:
                console.warn('Unknown message type:', data.type);
        }
    });

    ws.on('close', () => {
        console.log('Client disconnected');
        // Remove client from their room
        if (ws.roomId && rooms[ws.roomId]) {
            rooms[ws.roomId] = rooms[ws.roomId].filter(client => client !== ws);
            console.log(`Client left room: ${ws.roomId}. Remaining clients: ${rooms[ws.roomId].length}`);
            // If room becomes empty, delete it
            if (rooms[ws.roomId].length === 0) {
                delete rooms[ws.roomId];
            } else {
                 // Notify remaining client that a peer has left
                rooms[ws.roomId].forEach(client => {
                    if (client.readyState === WebSocket.OPEN) {
                        client.send(JSON.stringify({ type: 'peer_left', message: 'Your peer has disconnected.' }));
                    }
                });
            }
        }
    });

    ws.on('error', error => {
        console.error('WebSocket error:', error);
    });
});