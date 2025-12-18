# EventSphere - Event Management Platform

EventSphere is a comprehensive event management platform built with the MEAN stack (MongoDB, Express.js, Angular, Node.js). It provides a centralized solution for event organizers and participants to manage, collaborate, and engage with events.

## Features

### For Organizers
- Create and manage events with detailed information
- Assign tasks to team members with role-based permissions
- Track participant registration and attendance
- Post announcements and updates
- Collaborate through real-time chat and voting systems
- View analytics and performance metrics
- Manage multiple organizers with different permission levels

### For Participants
- Browse and discover events
- RSVP to events with one click
- View event details including location with maps
- Receive task assignments and track progress
- Get real-time announcements and updates
- View personal event history and contributions
- Participate in event discussions

## Tech Stack

- **Frontend**: Angular 20, TypeScript, HTML5, CSS3
- **Backend**: Node.js, Express.js, MongoDB, Mongoose
- **Authentication**: JWT (JSON Web Tokens)
- **Database**: MongoDB Atlas (or local MongoDB)
- **Styling**: Custom CSS with responsive design

## Prerequisites

- Node.js (v18 or higher)
- MongoDB (local or MongoDB Atlas account)
- npm or yarn package manager

## Installation & Setup

### 1. Clone the Repository
```bash
git clone <repository-url>
cd EventSphere
```

### 2. Backend Setup
```bash
cd backend
npm install
```

Create a `.env` file in the backend directory:
```env
MONGODB_URI=mongodb://localhost:27017/eventsphere
JWT_SECRET=your-super-secret-jwt-key-here
PORT=5000
NODE_ENV=development
```

### 3. Frontend Setup
```bash
cd frontend
npm install
```

### 4. Database Setup
Make sure MongoDB is running on your system or configure MongoDB Atlas connection string in the `.env` file.

## Running the Application

### Start the Backend Server
```bash
cd backend
npm start
# or for development with auto-restart
npm run dev
```

The backend server will run on `http://localhost:5000`

### Start the Frontend Development Server
```bash
cd frontend
npm start
# or
ng serve
```

The frontend application will run on `http://localhost:4200`

## API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Get current user
- `PUT /api/auth/profile` - Update profile
- `PUT /api/auth/change-password` - Change password

### Events
- `GET /api/events` - Get all events
- `GET /api/events/:id` - Get single event
- `POST /api/events` - Create event (organizers only)
- `PUT /api/events/:id` - Update event
- `DELETE /api/events/:id` - Delete event
- `POST /api/events/:id/rsvp` - RSVP to event
- `DELETE /api/events/:id/rsvp` - Cancel RSVP
- `POST /api/events/:id/chat` - Add chat message
- `POST /api/events/:id/chat/:messageId/vote` - Vote on message

### Tasks
- `GET /api/tasks/event/:eventId` - Get tasks for event
- `GET /api/tasks/my-tasks` - Get user's tasks
- `POST /api/tasks` - Create task (organizers only)
- `PUT /api/tasks/:id` - Update task
- `POST /api/tasks/:id/assign` - Assign task to user
- `PUT /api/tasks/:id/status` - Update task status

### Announcements
- `GET /api/announcements` - Get announcements
- `POST /api/announcements` - Create announcement (organizers only)
- `PUT /api/announcements/:id` - Update announcement
- `DELETE /api/announcements/:id` - Delete announcement
- `POST /api/announcements/:id/comments` - Add comment
- `POST /api/announcements/:id/reactions` - Add reaction

## Project Structure

```
EventSphere/
├── backend/
│   ├── config/
│   │   └── db.js
│   ├── middleware/
│   │   ├── authMiddleware.js
│   │   └── roleMiddleware.js
│   ├── models/
│   │   ├── User.js
│   │   ├── Event.js
│   │   ├── Task.js
│   │   └── Announcement.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── eventRoutes.js
│   │   ├── taskRoutes.js
│   │   └── announcementRoutes.js
│   ├── serve.js
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── core/
│   │   │   │   ├── guards/
│   │   │   │   ├── interceptors/
│   │   │   │   └── services/
│   │   │   ├── features/
│   │   │   │   ├── auth/
│   │   │   │   ├── dashboard/
│   │   │   │   ├── events/
│   │   │   │   ├── analytics/
│   │   │   │   └── profile/
│   │   │   ├── shared/
│   │   │   │   ├── navbar/
│   │   │   │   └── footer/
│   │   │   ├── app.ts
│   │   │   ├── app.html
│   │   │   ├── app.css
│   │   │   ├── app.routes.ts
│   │   │   └── app.config.ts
│   │   ├── main.ts
│   │   └── index.html
│   └── package.json
└── README.md
```

## Key Features Implementation

### Role-Based Access Control
- Organizers can create, edit, and delete events
- Participants can view events and RSVP
- Different permission levels for organizers (admin, moderator, member)

### Event Management
- Comprehensive event creation with categories, dates, venues
- RSVP system with participant tracking
- Real-time chat and voting for event planning
- Google Maps integration for venue navigation

### Task Management
- Task assignment and tracking
- Status updates and progress monitoring
- File attachments and collaboration tools

### Announcements
- Real-time announcements and updates
- Comment and reaction systems
- Targeted messaging to different audiences

## Development Notes

- The application uses JWT for authentication
- All API routes are protected with appropriate middleware
- Frontend uses Angular standalone components
- Responsive design works on desktop and mobile devices
- Error handling and loading states implemented throughout

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

This project is licensed under the MIT License.

## Support

For support and questions, please contact the development team or create an issue in the repository.
