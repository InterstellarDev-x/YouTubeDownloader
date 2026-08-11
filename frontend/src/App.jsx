import { Routes, Route } from "react-router-dom";
import CheckPage from "./pages/CheckPage.jsx";
import VideosPage from "./pages/VideosPage.jsx";
import AudioPage from "./pages/AudioPage.jsx";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<CheckPage />} />
      <Route path="/videos" element={<VideosPage />} />
      <Route path="/audio" element={<AudioPage />} />
    </Routes>
  );
}
