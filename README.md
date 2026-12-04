# PingMe

This is a full-stack real-time chat application built with the MERN stack (MongoDB, Express, React, Node.js) and Socket.io.

## Features

-   User authentication (login/signup)
-   Real-time messaging with Socket.io
-   Online user status
-   User profiles and profile updates
-   Image uploads with Cloudinary

## Technologies Used

**Frontend:**

-   React
-   Socket.io-client
-   Axios
-   Next.js App Router (TypeScript)
-   Tailwind CSS

**Backend:**

-   Node.js
-   Express
-   MongoDB
-   Socket.io
-   JWT for authentication
-   Cloudinary for image storage

## Getting Started

### Run locally with Docker Compose

From the repository root, copy `server/.env.example` to `server/.env` and set
`JWT_SECRET` to a random secret. Add Cloudinary credentials to enable image
uploads. Compose supplies the MongoDB connection and browser API URL.

```bash
docker compose up -d --build
```

Open [PingMe](http://localhost:5173). The [API status endpoint](http://localhost:5000/api/status)
is also available locally. Compose uses the installed `mongo:latest` image
(run `docker pull mongo:latest` once if needed) and stores chat data in a named
volume. Run `docker compose down` to stop the stack and keep the data.
After editing application code, rerun the startup command to rebuild.

### Prerequisites

-   Node.js (20.9 or later)
-   npm
-   MongoDB Atlas account or local MongoDB installation

### Installation

1.  **Clone the repository:**

    ```bash
    git clone https://github.com/SenithVijayantha/PingMe.git
    cd PingMe
    ```

2.  **Install server dependencies:**

    ```bash
    cd server
    npm install
    ```

3.  **Install client dependencies:**

    ```bash
    cd ../client
    npm install
    ```

### Configuration

#### Server

Create a `.env` file in the `server` directory and add the following environment variables:

```
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
NODE_ENV=dev

# Cloudinary credentials
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret
```

#### Client

Create a `.env` file in the `client` directory and add the following environment variable:

```
NEXT_PUBLIC_BACKEND_URL=http://localhost:5000
```

### Running the Application

1.  **Start the server:**

    ```bash
    cd server
    npm start
    ```

2.  **Start the client in a second terminal from the repository root:**

    ```bash
    cd client
    npm run dev
    ```

The application will be available at `http://localhost:5173`.

For production, set `NEXT_PUBLIC_BACKEND_URL` before building. In `client/`, run `npm run build` followed by `npm start`. Use a frontend origin allowed by the Express backend for cookie-based sessions.
