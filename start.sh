#!/bin/bash

# Configuration
export PORT=3003
export VITE_API_URL=http://localhost:3003

echo "Starting SQL Notebook Web..."
echo "Backend running on http://localhost:$PORT"
echo "Frontend running on http://localhost:5123"

# Function to kill all background processes spawned by this script
cleanup() {
    echo ""
    echo "Shutting down backend and frontend servers..."
    kill 0
}

# Trap SIGINT, SIGTERM, and EXIT to trigger cleanup
trap cleanup SIGINT SIGTERM EXIT

# Start backend
echo "Launching backend..."
cd backend
npm run dev &
BACKEND_PID=$!
cd ..

# Start frontend
echo "Launching frontend..."
cd frontend
npm run dev &
FRONTEND_PID=$!
cd ..

# Wait for background processes
wait $BACKEND_PID $FRONTEND_PID
