# Crop Advisory

A comprehensive farming platform providing crop advisory, soil health monitoring, weather insights, and market price information.

## Features

- 🌱 **Crop Advisory**: Get personalized crop recommendations
- 🌍 **Soil Health Monitoring**: Track and analyze soil conditions
- 🌤️ **Weather Insights**: Real-time weather data and forecasts
- 💰 **Market Prices**: Stay updated with current market trends
- 🐛 **Pest Detection**: Identify and manage crop pests
- 💬 **AI Chatbot**: Get instant farming advice
- 🌐 **Multi-language Support**: Available in multiple languages
- 🎨 **Modern UI**: Beautiful, responsive design with dark/light themes

## Tech Stack

- **Frontend**: React 18 + TypeScript + Vite
- **UI Components**: Shadcn/ui + Tailwind CSS
- **Routing**: React Router DOM
- **State Management**: React Context + TanStack Query
- **AI Integration**: Google Gemini API
- **Deployment**: GitHub Pages

## Local development

### Prerequisites

- Node.js 26 and npm
- Python 3.12 for the Flask API

### Installation

1. Clone the repository:
```bash
git clone https://github.com/abhinav21110/Crop-Advisory.git
cd Crop-Advisory
```

2. Install frontend dependencies from the repository root.
```bash
npm ci
```

3. In a second terminal, create and install the backend environment.
```bash
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r backend/requirements.txt
```

4. Start the frontend in the first terminal.
```bash
npm run dev
```

5. Start Flask in the second terminal, from the repository root.
```bash
python backend/app.py
```

Open [http://localhost:8080](http://localhost:8080). Flask listens on [http://localhost:5000](http://localhost:5000), and its model-free health endpoint is [http://localhost:5000/health](http://localhost:5000/health).

Check the API from the repository root with `curl -fsS http://localhost:5000/health`; it should return `"success": true` and `"model_loaded": false` without private keys or model files.

The health endpoint reports a successful API startup without model files. Prediction routes need `Models/crop_model.pkl` and any matching scaler file; model files are excluded from Git. Gemini chatbot access is optional and can use `VITE_GEMINI_API_KEY` in a root `.env` file; restart Vite after changing it.

### Try the sample field

On **Today**, choose **Open sample field**. Read the suggested check, enter an observation, and save it. Reload the page to see the same observation in the journal. **Fields** shows the field in this browser's guest workspace. A private window starts with a separate workspace.

Vite forwards `/api` to Flask on port 5000. The field journal uses Flask and SQLite with an anonymous browser cookie. A hosted copy needs Flask available at the same origin under `/api`.

**Today** fetches weather for the sample field's area, Ludhiana, Punjab, through Flask. The panel shows the current temperature, the highest forecast chance of precipitation tomorrow, and the time CropCare retrieved the forecast. You can keep recording observations if weather is unavailable.

Weather data comes from [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This portfolio demo uses their [non-commercial forecast API](https://open-meteo.com/en/terms).

## Building for Production

Run `npm run lint` to check the frontend before building.

### Local Build
```bash
npm run build
```

### GitHub Pages Build
```bash
npm run build:gh-pages
```

## Deployment

This project supports deployment to both GitHub Pages and Vercel.

### GitHub Pages (Recommended)

Already configured with a workflow at `.github/workflows/gh-pages.yml`.

Steps:
1. Ensure repo name is `Crop-Advisory` (matches base path).
2. Push to `main`.
3. In GitHub → Settings → Pages, set Source to "GitHub Actions". The workflow builds with `VITE_BASE=/Crop-Advisory/` and publishes `dist`.

Local build for Pages:
```bash
npm run build:gh-pages
```
Artifacts are in `dist/`. A `public/404.html` is included for SPA routing.

Production URL: `https://abhinav21110.github.io/Crop-Advisory/`

### Vercel

Steps:
1. Import the repo in Vercel.
2. Build command: `npm run build`
3. Output directory: `dist`
4. Environment variable (optional): none required; base is `/` by default.

`vercel.json` includes SPA rewrites so deep links resolve to `index.html`.

## Project Structure

```
src/
├── components/          # Reusable UI components
├── contexts/           # React contexts for state management
├── data/              # Static data and sample data
├── hooks/             # Custom React hooks
├── lib/               # Utility functions
├── pages/             # Page components
├── services/          # API services and external integrations
└── assets/            # Images and static assets
```

## Optional environment variables

| Variable | Description | Required |
|----------|-------------|----------|
| `VITE_GEMINI_API_KEY` | Google Gemini API key for AI chatbot | No |

For project direction and planned work, see [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md).

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Support

If you encounter any issues or have questions, please:
1. Check the [Issues](https://github.com/abhinav21110/Crop-Advisory/issues) page
2. Create a new issue with detailed information
3. Contact the development team

## Acknowledgments

- [Shadcn/ui](https://ui.shadcn.com/) for beautiful UI components
- [Tailwind CSS](https://tailwindcss.com/) for utility-first CSS framework
- [Google Gemini](https://ai.google.dev/) for AI capabilities
- [React](https://react.dev/) for the amazing framework
