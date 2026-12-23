import { NotificationItemTarget } from '@/components/NotificationItemTarget';
import { NotificationManager } from '@/components/NotificationManager';
import React, { useState, useEffect, useCallback } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Navigation } from "@/components/Navigation";
import { PinProtectionDialog } from "@/components/PinProtectionDialog";
import { InstanceBlocker } from "@/components/InstanceBlocker";
import { KommenszlapfAuthProvider } from "@/lib/kommenszlapfAuth";
import { AppSettings, COLOR_THEMES, DEFAULT_SETTINGS } from "@/types/settings";
import { applyColorThemeToDocument } from "@/lib/theme";
import Index from "./pages/Index";
import Archive from "./pages/Archive";
import Calendar from "./pages/Calendar";
import Categories from "./pages/Categories";
import Lists from "./pages/Lists";
import Projects from "./pages/Projects";
import Results from "./pages/Results";
import History from "./pages/History";
import RecentlyDeletedUnified from "./pages/RecentlyDeletedUnified";
import Timetable from "./pages/Timetable";
import Guide from "./pages/Guide";
import NotFound from "./pages/NotFound";
import AuthConfirmed from "./pages/AuthConfirmed";
import ResetPassword from "./pages/ResetPassword";
import Data from "./pages/Data";

const queryClient = new QueryClient();

const App = () => {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadSettings = useCallback(() => {
    const saved = localStorage.getItem('appSettings');
    if (saved) {
      try {
        const parsed = { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
        setSettings(parsed);
        setIsUnlocked(!(parsed.pinProtection && parsed.pinHash));
        return;
      } catch (e) {
        console.error('Failed to load settings:', e);
      }
    }
    setSettings(DEFAULT_SETTINGS);
    setIsUnlocked(true);
  }, []);

  useEffect(() => {
    // Load settings and subscribe to updates
    loadSettings();
    setIsLoading(false);

    const handleSettingsUpdated = () => loadSettings();
    window.addEventListener('appSettingsUpdated', handleSettingsUpdated);
    window.addEventListener('storage', handleSettingsUpdated);
    return () => {
      window.removeEventListener('appSettingsUpdated', handleSettingsUpdated);
      window.removeEventListener('storage', handleSettingsUpdated);
    };
  }, [loadSettings]);

  // Apply dark mode and brightness from settings
  useEffect(() => {
    if (settings) {
      if (settings.darkMode) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      document.documentElement.style.filter = `brightness(${settings.brightness / 100})`;

      const theme = COLOR_THEMES.find(t => t.id === settings.colorTheme);
      if (theme) {
        applyColorThemeToDocument(theme.colors);
      }
    }
  }, [settings]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-xl">Loading...</div>
      </div>
    );
  }

  return (
    <InstanceBlocker>
    <QueryClientProvider client={queryClient}>
    <KommenszlapfAuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        
        {/* PIN Protection Overlay */}
        {settings?.pinProtection && settings?.pinHash && !isUnlocked && (
          <>
            <div 
              className="fixed inset-0 z-40 bg-background/80 backdrop-blur-md pin-blur-overlay" 
              aria-hidden="true"
            />
            <PinProtectionDialog
              open={true}
              onSuccess={() => setIsUnlocked(true)}
              pinHash={settings.pinHash}
            />
          </>
        )}
        
        <BrowserRouter>
          <Navigation />
          <NotificationManager />
          <NotificationItemTarget />
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/archive" element={<Archive />} />
            <Route path="/calendar" element={<Calendar />} />
            <Route path="/categories" element={<Categories />} />
            <Route path="/lists" element={<Lists />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/results" element={<Results />} />
            <Route path="/history" element={<History />} />
            <Route path="/recently-deleted" element={<RecentlyDeletedUnified />} />
            <Route path="/timetable" element={<Timetable />} />
            <Route path="/guide" element={<Guide />} />
            <Route path="/auth/confirmed" element={<AuthConfirmed />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/data" element={<Data />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </KommenszlapfAuthProvider>
    </QueryClientProvider>
    </InstanceBlocker>
  );
};

export default App;
