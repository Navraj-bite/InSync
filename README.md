# InSync

A Chrome extension that automatically organizes your browser tabs into smart groups.

![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-green) ![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue)

## Features

- **Auto Mode** - Automatically categorizes tabs into logical groups (News, Social Media, Shopping, Development, etc.)
- **Manual Mode** - Define your own categories and let InSync sort tabs into them
- **Tab Management** - Move tabs between groups or remove them with hover actions
- **Custom Colors** - Pick colors for each group using the built-in color picker
- **Smart Grouping** - Creates Chrome tab groups with a single click
- **Ambiguous Tab Handling** - When a tab could fit multiple categories, you decide where it goes

## Installation

### Extension Setup

1. Clone this repository
   ```bash
   git clone https://github.com/yourusername/insync.git
   ```

2. Open Chrome and go to `chrome://extensions/`

3. Enable **Developer mode** (toggle in top right)

4. Click **Load unpacked** and select the `extension` folder

### Backend Setup

1. Navigate to the backend folder
   ```bash
   cd insync/backend
   ```

2. Create a virtual environment
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. Install dependencies
   ```bash
   pip install -r requirements.txt
   ```

4. Create a `.env` file with your Groq API key
   ```
   GROQ_API_KEY=your-api-key-here
   ```

   Get a free API key at [console.groq.com](https://console.groq.com)

5. Start the server
   ```bash
   uvicorn main:app --reload --host 0.0.0.0 --port 8000
   ```

## Usage

1. Click the Arcus extension icon in Chrome
2. Choose **Auto** or **Manual** mode
3. If using Manual mode, enter your categories (comma-separated)
4. Click **Organize Tabs**
5. Review the categorized tabs
6. Click **Create Group** to create Chrome tab groups

## Tech Stack

- **Frontend**: JavaScript, Chrome Extension APIs (Manifest V3)
- **Backend**: Python, FastAPI
- **API**: Groq (Llama 3.1)

## Project Structure

```
insync/
├── extension/
│   ├── manifest.json
│   ├── popup.html
│   ├── popup.css
│   ├── popup.js
│   └── background.js
└── backend/
    ├── main.py
    ├── requirements.txt
    └── .env
```

## License

MIT License
