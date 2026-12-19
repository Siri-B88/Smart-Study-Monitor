# 🧠 Smart Study Monitor
### AI-Powered Smart Learning, Focus Tracking & Distraction Detection System

Smart Study Monitor is an AI-integrated, full-stack web application designed to help students improve their study habits, maintain concentration, and manage their learning activities effectively.

The system combines Artificial Intelligence, Machine Learning, Computer Vision, Natural Language Processing (NLP), and browser activity monitoring to provide an intelligent study environment.

It monitors study sessions, identifies potential distractions, tracks website activities, detects mobile phones using a webcam, and provides personalized study insights through an interactive dashboard.

The platform also includes a dedicated Parent Dashboard that allows parents to monitor their linked students' study consistency and progress while maintaining student privacy.

---

## 📌 Table of Contents

1. Project Overview
2. Key Features
3. System Architecture
4. Technology Stack
5. AI Models and Algorithms
6. Student Module
7. Parent Module
8. Chrome Extension
9. Database Design
10. API Documentation
11. Project Structure
12. Installation and Setup
13. Running the Application
14. Future Scope
15. Privacy and Security
16. Contributors

---

## 🎯 1. Project Overview

Traditional study methods often lack an effective mechanism to measure concentration, identify distractions, and analyze study consistency.

Smart Study Monitor addresses these challenges through an intelligent monitoring system that integrates multiple AI technologies.

The application provides:

- Real-time study session monitoring.
- Automatic website activity classification.
- Phone detection using YOLO object detection.
- Pomodoro-based study management.
- Task and productivity tracking.
- AI-powered learning assistance.
- Reading and study resources.
- Gamified learning experience.
- Student performance analytics.
- Parent monitoring dashboard.

The primary objective is to create a productive and interactive learning environment using AI-driven insights.

---

## ✨ 2. Key Features

### 👨‍🎓 Student Dashboard

- **Task Management:** Create, organize, and track study tasks.
- **Pomodoro Timer:** Manage study sessions using structured focus and break intervals.
- **Study Journey:** Earn XP, unlock levels, maintain streaks, and collect badges.
- **Live Monitor:** Monitor study sessions and detect potential distractions.
- **Website Activity Tracking:** Automatically classify websites as productive or distracting.
- **AI Companion:** Get AI-powered assistance for learning and understanding study materials.
- **Reading Room:** Access study resources and reference materials.
- **Relax Zone:** Access relaxation features during breaks.
- **Analytics Dashboard:** View study duration, productivity, and activity reports.
- **Settings:** Manage personal preferences and application settings.

### 👨‍👩‍👧 Parent Dashboard

The Parent Module provides an overview of the linked student's study activities.

Features include:

- Linked student monitoring.
- Completed study session statistics.
- Weekly study reports.
- Average study duration.
- Study consistency analysis.
- Productivity progress visualization.

The parent dashboard is designed with privacy restrictions and does not expose private browsing activity, study topic names, or webcam recordings.

---

## 🏗️ 3. System Architecture

The project follows a modular full-stack architecture.

### Architecture Flow

```mermaid
flowchart TD
    A[Student / Parent] --> B[React Frontend]
    B --> C[FastAPI Backend]

    C --> D[Authentication Module]
    C --> E[Study Management]
    C --> F[Analytics Module]
    C --> G[AI Processing Module]

    G --> H[BERT Website Classifier]
    G --> I[YOLO Phone Detection]
    G --> J[AI Companion and RAG]

    K[Chrome Extension] --> C
    L[Webcam] --> I

    D --> M[(PostgreSQL Database)]
    E --> M
    F --> M

    C --> B
```

### Architecture Explanation

1. **Frontend Layer:** Provides the user interface for students and parents.
2. **Backend Layer:** Handles application logic, authentication, database operations, and API requests.
3. **AI Layer:** Processes website classification, phone detection, and AI-based learning assistance.
4. **Chrome Extension:** Collects permitted browser activity information and communicates with the backend.
5. **Database Layer:** Stores user accounts, study sessions, tasks, and analytics information.

---

## 💻 4. Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React.js, Vite |
| Backend | Python, FastAPI |
| Database | PostgreSQL |
| ORM | SQLAlchemy |
| Database Migration | Alembic |
| Authentication | JWT, Argon2 |
| API Communication | REST API |
| API Testing | Swagger UI |
| Website Classification | BERT, Logistic Regression |
| Object Detection | YOLO11s |
| Computer Vision | OpenCV |
| Deep Learning | PyTorch |
| Browser Monitoring | Chrome Extension, Manifest V3 |
| AI Integration | Ollama |
| Semantic Search | MiniLM Embeddings |
| AI Knowledge Retrieval | RAG |

---

## 🤖 5. AI Models and Algorithms

### 5.1 BERT – Website Classification

BERT (Bidirectional Encoder Representations from Transformers) is used to understand website content and classify browsing activity.

The system uses BERT-based text representations with a Logistic Regression classification layer to categorize website content.

**Working Process:**

1. Website activity is captured through the Chrome Extension.
2. Relevant permitted website information is processed.
3. BERT extracts contextual text representations.
4. Logistic Regression performs classification.
5. The result is categorized into productive or distracting activity.
6. The backend processes the classification result for study analytics.

### 5.2 YOLO11s – Phone Detection

YOLO11s is used for real-time mobile phone detection through webcam frames.

**Working Process:**

1. OpenCV captures webcam frames.
2. Frames are processed for object detection.
3. YOLO11s identifies objects in the frames.
4. The model predicts detected objects and confidence scores.
5. Potential phone-related distractions are recorded by the monitoring system.

**Technologies Used:**
- YOLO11s
- OpenCV
- PyTorch

### 5.3 OpenCV

OpenCV is used for webcam access, image processing, and frame preparation before sending frames to the object detection model.

### 5.4 PyTorch

PyTorch provides the deep learning execution environment used by the YOLO model.

### 5.5 MiniLM Embeddings

MiniLM generates semantic vector representations of text, helping the AI Companion retrieve relevant information from study materials.

### 5.6 Retrieval-Augmented Generation (RAG)

RAG combines information retrieval with AI-generated responses.

It allows the AI Companion to retrieve relevant information from available learning materials before generating an answer.

### 5.7 Ollama

Ollama is used to run and integrate a locally hosted language model for AI-powered assistance.

---

## 🧩 6. Student Module

The Student Module contains the main learning and productivity features.

| Module | Description |
|---|---|
| Dashboard | Overview of study activities |
| Task Manager | Create and manage study tasks |
| Pomodoro Timer | Structured focus sessions |
| Study Journey | XP, levels, streaks, and badges |
| Live Monitor | Real-time distraction monitoring |
| Website Tracker | Website activity classification |
| AI Companion | AI-based learning assistance |
| Reading Room | Study resources and reference materials |
| Relax Zone | Break-time activities |
| Analytics | Study statistics and progress reports |
| Settings | User preferences |

---

## 👨‍👩‍👧 7. Parent Module

The Parent Module helps parents understand their linked student's study consistency.

It provides:

- Student account linking.
- Completed timer session statistics.
- Weekly progress reports.
- Average study duration.
- Study consistency reports.
- Visual performance analytics.

**Privacy Approach:**

The Parent Module focuses on study progress rather than personal surveillance. It does not provide access to private browsing content, study topic names, or webcam recordings.

---

## 🌐 8. Chrome Extension

The Chrome Extension is developed using Chrome Extension Manifest V3.

Its primary responsibility is to monitor permitted browser activity and communicate relevant information to the backend.

### Working Process

1. The extension observes supported browser activity.
2. Relevant website information is collected according to the monitoring permissions.
3. Website information is sent to the backend through API requests.
4. The BERT-based classification system processes the content.
5. The classification result is used for study activity analytics.
6. The dashboard displays the processed information.

### Technologies

- Chrome Extension Manifest V3
- JavaScript
- REST API
- FastAPI
- BERT Classification

---

## 🗄️ 9. Database Design

PostgreSQL is used as the primary relational database.

SQLAlchemy is used as the ORM to interact with database tables, while Alembic manages database schema migrations.

### Why PostgreSQL?

PostgreSQL was selected because:

- It provides structured relational data storage.
- It supports relationships between users, tasks, and study sessions.
- It offers transaction management.
- It provides data consistency and integrity.
- It is suitable for managing application analytics and historical records.

### Main Data Categories

- User accounts and authentication.
- Student-parent relationships.
- Study tasks.
- Study sessions.
- Timer records.
- Website activity classifications.
- Productivity statistics.
- Study journey progress.

---

## 🔌 10. API Documentation

FastAPI is used to develop RESTful APIs for communication between the frontend, Chrome Extension, and backend services.

### Swagger UI

FastAPI automatically generates interactive API documentation using Swagger UI.

After starting the backend, access:

`http://localhost:8000/docs`

Swagger allows developers to:

- View available API endpoints.
- Understand request parameters.
- Submit HTTP requests.
- Inspect API responses.
- Test backend functionality.

### API Communication Flow

```mermaid
sequenceDiagram
    participant U as User
    participant F as React Frontend
    participant A as FastAPI
    participant D as PostgreSQL

    U->>F: Perform an action
    F->>A: Send HTTP Request
    A->>D: Process database operation
    D-->>A: Return result
    A-->>F: HTTP Response
    F-->>U: Display updated information
```

---

## 📁 11. Project Structure

The following is a logical overview of the project's main components. Actual folders may contain additional files.

```text
Smart_Study_Monitor/
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── vite.config.js
│
├── backend/
│   ├── main.py
│   ├── models/
│   ├── schemas/
│   ├── routes/
│   ├── services/
│   └── database/
│
├── extension/
│   ├── manifest.json
│   ├── background.js
│   ├── content.js
│   └── popup/
│
├── datasets/
│
├── runs/
│
├── app.py
├── train_phone.py
├── yolo11s.pt
├── requirements.txt
├── .env
└── README.md
```

---

## ⚙️ 12. Installation and Setup

### Prerequisites

Install the following before running the project:

- Python 3.10 or later (compatible with project dependencies).
- Node.js and npm.
- PostgreSQL.
- Google Chrome.
- Git.

### Step 1: Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
```

```bash
cd Smart_Study_Monitor
```

### Step 2: Backend Setup

Create and activate a Python virtual environment.

**Windows:**

```bash
python -m venv .venv
.venv\Scripts\activate
```

Install backend dependencies:

```bash
pip install -r requirements.txt
```

### Step 3: Database Configuration

Create a PostgreSQL database named:

```sql
CREATE DATABASE smart_study;
```

Configure the database connection and other required environment variables in the `.env` file.

Never commit database passwords, secret keys, or other credentials to GitHub.

### Step 4: Frontend Setup

Navigate to the frontend directory:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

### Step 5: Chrome Extension Setup

1. Open Google Chrome.
2. Navigate to `chrome://extensions/`.
3. Enable Developer Mode.
4. Select Load Unpacked.
5. Select the extension directory.
6. Verify that the extension is enabled.

---

## ▶️ 13. Running the Application

### Start the Backend

From the project root:

```bash
uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```

Backend URL:

`http://localhost:8000`

Swagger Documentation:

`http://localhost:8000/docs`

### Start the Frontend

Open another terminal:

```bash
cd frontend
npm run dev
```

Frontend URL:

`http://localhost:5173`

### Access the Application

Open the frontend URL in your browser and log in to access the application.

*Note: Configure the environment variables, database migrations, model paths, and any required AI services before starting the complete application.*

---

## 🚀 14. Future Scope

Smart Study Monitor can be extended with several advanced AI-powered capabilities.

### 1. AI Notes Understanding

The AI Companion can be enhanced to read complete study notes and explain concepts in simple, understandable language.

### 2. Multilingual AI Learning

Support for multiple languages can help students understand complex academic concepts in their preferred language.

### 3. AI Reference Book Assistant

Students could upload or access authorized reference books, allowing AI to retrieve relevant chapters and explain concepts with references to the original material.

### 4. Intelligent Study Recommendations

AI can analyze study patterns and recommend suitable study schedules, learning resources, and productivity improvements.

### 5. Advanced Learning Analytics

More detailed analytics can identify study patterns and help students understand their learning consistency over time.

### 6. Personalized AI Study Companion

An advanced AI Companion could provide:
- Concept explanations.
- Automatic note summarization.
- Question answering from uploaded materials.
- Practice questions.
- Study recommendations.
- Personalized learning assistance.

### 7. Improved Parent Insights

Additional privacy-preserving reports can help parents understand long-term study consistency and academic engagement.

---

## 🔐 15. Privacy and Security

The application follows a privacy-conscious approach to study monitoring.

- JWT-based authentication.
- Argon2 password hashing.
- Role-based access for student and parent modules.
- Controlled parent-student linking.
- Restricted access to student information.
- No sharing of private browsing content with parents.
- No webcam recording access for parents.
- Secure handling of API requests.
- Environment-based configuration for sensitive credentials.

---

## 👥 16. Contributors

**Project Name:** Smart Study Monitor

**Program:** MSIS – Cyber Security

**Institution:** Manipal

**Repository:** Smart_Study_Monitor

Developed as an academic project to explore the integration of Artificial Intelligence, Computer Vision, NLP, and full-stack web development in intelligent learning environments.

---

## 📜 License

This project is developed for academic and educational purposes.

Third-party libraries, pretrained models, and datasets remain subject to their respective licenses and usage conditions.

---

### ⭐ Smart Study Monitor

**Study Smarter. Stay Focused. Learn Better.**

An intelligent approach to building productive study habits through AI-powered learning and monitoring.
