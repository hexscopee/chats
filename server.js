const express = require('express');
const http = require('http');
const socketIo = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// Serve the HTML file
app.get('/', (req, res) => {
    res.sendFile(__dirname + '/index.html');
});

// Store connected users
let users = [];
let waitingUser = null;

io.on('connection', (socket) => {
    console.log('Someone connected:', socket.id);
    
    // New user wants to chat
    socket.on('user-join', (username) => {
        socket.username = username;
        
        // If someone is waiting, pair them
        if (waitingUser) {
            // Pair the waiting user with this new user
            const roomId = `room_${waitingUser.id}_${socket.id}`;
            
            socket.join(roomId);
            waitingUser.socket.join(roomId);
            
            // Notify both they're matched
            io.to(roomId).emit('matched', {
                partner: waitingUser.username,
                roomId: roomId
            });
            
            // Clear waiting user
            waitingUser = null;
        } else {
            // No one waiting, add to waiting list
            waitingUser = {
                id: socket.id,
                username: username,
                socket: socket
            };
            socket.emit('waiting', 'Looking for a chat partner...');
        }
    });
    
    // Handle sending messages
    socket.on('send-message', (data) => {
        const rooms = Array.from(socket.rooms);
        const roomId = rooms.find(r => r.startsWith('room_'));
        
        if (roomId) {
            socket.to(roomId).emit('receive-message', {
                message: data.message,
                username: socket.username,
                time: new Date().toLocaleTimeString()
            });
        }
    });
    
    // Handle typing indicator
    socket.on('typing', () => {
        const rooms = Array.from(socket.rooms);
        const roomId = rooms.find(r => r.startsWith('room_'));
        if (roomId) {
            socket.to(roomId).emit('user-typing', socket.username);
        }
    });
    
    socket.on('stop-typing', () => {
        const rooms = Array.from(socket.rooms);
        const roomId = rooms.find(r => r.startsWith('room_'));
        if (roomId) {
            socket.to(roomId).emit('user-stop-typing');
        }
    });
    
    // Handle disconnection
    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.username);
        
        // If this was the waiting user, remove them
        if (waitingUser && waitingUser.id === socket.id) {
            waitingUser = null;
        }
        
        // Notify partner if they were in a room
        const rooms = Array.from(socket.rooms);
        const roomId = rooms.find(r => r.startsWith('room_'));
        if (roomId) {
            socket.to(roomId).emit('partner-disconnected', 'Your partner has left the chat');
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});