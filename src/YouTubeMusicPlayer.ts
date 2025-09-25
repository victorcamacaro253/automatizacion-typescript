import { chromium, Browser, BrowserContext, Page } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';
import { YouTubePlayerConfig, VideoInfo } from './types';
import { exec } from 'child_process';
import { promisify } from 'util';
const execAsync = promisify(exec);

class Logger {
  private static ensureLogDirectory(): void {
    const logDir = path.dirname('youtube_player.log');
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
  }

  private static getTimestamp(): string {
    return new Date().toISOString();
  }

  private static writeToFile(message: string): void {
    this.ensureLogDirectory();
    fs.appendFileSync('youtube_player.log', message + '\n', 'utf8');
  }

  static info(message: string): void {
    const logMessage = `${this.getTimestamp()} - INFO - ${message}`;
    console.log(logMessage);
    this.writeToFile(logMessage);
  }

  static error(message: string): void {
    const logMessage = `${this.getTimestamp()} - ERROR - ${message}`;
    console.error(logMessage);
    this.writeToFile(logMessage);
  }

  static warn(message: string): void {
    const logMessage = `${this.getTimestamp()} - WARN - ${message}`;
    console.warn(logMessage);
    this.writeToFile(logMessage);
  }
}

export class YouTubeMusicPlayer {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private config: YouTubePlayerConfig;

  constructor(config: YouTubePlayerConfig) {
    this.config = config;
  }

  private async ensureDirectory(dirPath: string): Promise<void> {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  }

  async setupBrowser(): Promise<boolean> {
    try {
      Logger.info('🚀 Configurando navegador...');
      
      this.browser = await chromium.launch({
        headless: this.config.headless,
        slowMo: this.config.slowMo,
        args: [
          '--start-maximized',
          '--disable-blink-features=AutomationControlled',
          '--disable-extensions'
        ]
      });

      this.context = await this.browser.newContext({
        viewport: { width: 1080, height: 1080 },
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      });

      await this.context.addInitScript(`
        Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
      `);

      this.page = await this.context.newPage();
      Logger.info('✅ Navegador configurado correctamente');
      return true;

    } catch (error) {
      Logger.error(`❌ Error configurando navegador: ${error}`);
      return false;
    }
  }

  async navigateToYouTube(): Promise<boolean> {
    try {
      const url = "https://www.youtube.com";
      Logger.info(`🌐 Navegando a: ${url}`);
      
      if (!this.page) throw new Error('Página no inicializada');

      await this.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await this.page.waitForSelector('a#logo', { timeout: 10000 });
      Logger.info('✅ YouTube cargado correctamente');
      return true;

    } catch (error) {
      Logger.error(`❌ Error navegando a YouTube: ${error}`);
      return false;
    }
  }

  async searchSong(songName: string): Promise<boolean> {
    try {
      Logger.info(`🔍 Buscando canción: ${songName}`);
      
      if (!this.page) throw new Error('Página no inicializada');

      let searchBox = await this.page.$('input#search') || 
                     await this.page.$('input[name="search_query"]');

      if (!searchBox) {
        throw new Error('No se encontró la barra de búsqueda');
      }

      await searchBox.click();
      await searchBox.fill(songName);
      await searchBox.press('Enter');
      
      await this.page.waitForSelector('ytd-video-renderer', { timeout: 10000 });
      Logger.info('✅ Resultados de búsqueda cargados');
      return true;

    } catch (error) {
      Logger.error(`❌ Error buscando canción: ${error}`);
      return false;
    }
  }

  private async selectFirstVideo(): Promise<any> {
    if (!this.page) throw new Error('Página no inicializada');

    const selectors = [
      'ytd-video-renderer #video-title',
      'a#video-title',
      'ytd-rich-item-renderer #video-title',
      'ytd-playlist-video-renderer #video-title'
    ];

    for (const selector of selectors) {
      const videos = await this.page.$$(selector);
      if (videos.length > 0) {
        return videos[0];
      }
    }
    throw new Error('No se encontraron videos en los resultados');
  }

  private parseDuration(durationText: string): number {
    const parts = durationText.split(':').map(part => parseInt(part));
    
    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    } else if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    return 180; // 3 minutos por defecto
  }


  async getVideoInfo(): Promise<VideoInfo> {
    if (!this.page) {
        throw new Error('Página no inicializada');
    }

    // Esperar a que la página cargue completamente
    await this.page.waitForTimeout(2000);

    const durationElement = await this.page.$('.ytp-time-duration');
    const viewsElement = await this.page.$('#info-container span:has-text("vistas")');
    const titleElement = await this.page.$('#title h1 yt-formatted-string, #title h1');
    const channelElement = await this.page.$('#owner #channel-name a, #upload-info yt-formatted-string');
    const likesElement = await this.page.$('#top-level-buttons yt-formatted-string#text:has-text("Me gusta")');
    
    let duration = 180;
    let views: string | undefined;
    let title: string | undefined;
    let channel: string | undefined;
    let likes: string | undefined;

    // Obtener duración
    if (durationElement) {
        const durationText = (await durationElement.textContent() || '').trim();
        duration = this.parseDuration(durationText);
    }

    // Obtener vistas (intentar diferentes selectores)
    if (!viewsElement) {
        // Intentar con otro selector común
        const alternativeViews = await this.page.$('#info span:has-text("vistas")');
        if (alternativeViews) {
            views = await alternativeViews.textContent() || undefined;
        }
    } else {
        views = await viewsElement.textContent() || undefined;
    }

    // Obtener título
    if (titleElement) {
        title = (await titleElement.textContent() || '').trim();
    }

    // Obtener canal
    if (channelElement) {
        channel = (await channelElement.textContent() || '').trim();
    }

    // Obtener likes
    if (likesElement) {
        likes = (await likesElement.textContent() || '').trim();
    }

    // Si no encontramos vistas, intentar método alternativo
    if (!views) {
        views = await this.extractViewsAlternative();
    }

    return {
        duration,
        views,
        url: this.page.url(),
        title,
        channel,
        likes
    };
}

private async extractViewsAlternative(): Promise<string | undefined> {
    if (!this.page) return undefined;

    try {
        // Intentar buscar el texto de vistas en diferentes lugares
        const pageText = await this.page.textContent('body');
        if (pageText) {
            // Buscar patrones comunes de vistas
            const viewsMatch = pageText.match(/(\d+(?:\.\d+)?[KM]?)\s*(vistas|views)/i);
            if (viewsMatch) {
                return viewsMatch[1] + ' vistas';
            }
            
            // Buscar números grandes que podrían ser vistas
            const numberMatch = pageText.match(/\b(\d{1,3}(?:,\d{3})*)\s*(vistas|views)\b/i);
            if (numberMatch) {
                return numberMatch[1] + ' vistas';
            }
        }
    } catch (error) {
        Logger.warn('⚠️ No se pudieron extraer vistas con método alternativo');
    }
    
    return undefined;
}

  async playFirstVideo(): Promise<VideoInfo> {
    try {
      Logger.info('▶️ Intentando reproducir el primer video...');
      
      if (!this.page) throw new Error('Página no inicializada');

      const firstVideo = await this.selectFirstVideo();
      await firstVideo.scrollIntoViewIfNeeded();
      await this.page.waitForTimeout(500);
      
      await this.takeScreenshot('antes_de_reproducir.png');

      try {
        await firstVideo.click({ timeout: 5000 });
      } catch (clickError) {
        Logger.warn(`⚠️ Click normal falló, intentando force click: ${clickError}`);
        await firstVideo.click({ force: true });
      }

      Logger.info('✅ Click realizado en el primer video');

      // Manejar anuncios
      await this.handleAds();

      // Esperar reproductor
      await this.page.waitForSelector('video', { timeout: 10000 });

          // Obtener la URL actual después de la navegación
   
      // Obtener información del video
      const videoInfo = await this.getVideoInfo();
      
      Logger.info(`⏱️ Duración del video: ${videoInfo.duration} segundos`);
      if (videoInfo.views) {
        Logger.info(`👁️ ${videoInfo.views}`);
      }

         if (videoInfo.channel) {
            Logger.info(`👤 Canal: ${videoInfo.channel}`);
        }
        if (videoInfo.likes) {
            Logger.info(`👍 Likes: ${videoInfo.likes}`);
        }
      // Verificar que estamos en una página de video
      if (videoInfo.url.includes('watch?v=')) {
        Logger.info(`✅ Video cargado: ${videoInfo.url}`);
        await this.takeScreenshot('video_reproduciendose.png');
      }

      console.log('\n' + '='.repeat(50));
      console.log('🎵 VIDEO ENCONTRADO - INFORMACIÓN COMPLETA');
      console.log(`📺 Título: ${videoInfo.title || 'No disponible'}`);
      console.log(`⏱️ Duración: ${videoInfo.duration} segundos`);
      console.log(`👁️ Vistas: ${videoInfo.views || 'No disponible'}`);
      console.log(`👤 Canal: ${videoInfo.channel || 'No disponible'}`);
      console.log(`👍 Likes: ${videoInfo.likes || 'No disponible'}`);
      if (videoInfo.views) console.log(`👁️ Vistas: ${videoInfo.views}`);
      console.log('='.repeat(50));

      return videoInfo;

    } catch (error) {
      Logger.error(`❌ Error reproduciendo video: ${error}`);
      await this.takeScreenshot('error_reproduciendo.png');
      throw error;
    }
  }

  private async handleAds(): Promise<void> {
    if (!this.page) return;

    try {
      const skipButton = await this.page.$('button.ytp-ad-skip-button, button:has-text("Saltar anuncio")');
      if (skipButton && await skipButton.isVisible()) {
        await skipButton.click();
        Logger.info('✅ Anuncio saltado');
      }
    } catch (error) {
      Logger.warn(`⚠️ No se pudo saltar anuncio: ${error}`);
    }
  }

  async takeScreenshot(filename?: string): Promise<string | null> {
    try {
      if (!this.page) throw new Error('Página no inicializada');

      if (!filename) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        filename = `screenshots/youtube_${timestamp}.png`;
      }

      await this.ensureDirectory(path.dirname(filename));
      await this.page.screenshot({ path: filename, fullPage: true });
      Logger.info(`📸 Screenshot guardado: ${filename}`);
      return filename;

    } catch (error) {
      Logger.error(`❌ Error tomando screenshot: ${error}`);
      return null;
    }
  }

  async runAutomation(songName: string = "Despacito Luis Fonsi"): Promise<boolean> {
    try {
      Logger.info('🚀 Iniciando automatización de YouTube Music Player');

      // Crear directorios necesarios
      await this.ensureDirectory('screenshots');

      if (!await this.setupBrowser()) {
        throw new Error('Error configurando navegador');
      }

      if (!await this.navigateToYouTube()) {
        throw new Error('Error navegando a YouTube');
      }

      if (!await this.searchSong(songName)) {
        throw new Error('Error buscando canción');
      }

      const videoInfo = await this.playFirstVideo();
      Logger.info('✅ Automatización completada exitosamente');
      
      Logger.info(`🎶 Reproduciendo: ${songName}`);

     const waitTime= videoInfo.duration;
    Logger.info(`⏳ Reproduciendo video completo (${waitTime} segundos)...`);

    this.showProgress(waitTime)
      await this.delay(waitTime * 1000);

      return true;

    } catch (error) {
      Logger.error(`❌ Error en la automatización: ${error}`);
      await this.takeScreenshot('error_final.png');
      return false;
    } finally {
      await this.cleanup();
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Método adicional para mostrar progreso
private async showProgress(totalSeconds: number): Promise<void> {
    const interval = 10; // Mostrar progreso cada 10 segundos
    let elapsed = 0;
    
    const progressInterval = setInterval(() => {
        elapsed += interval;
        const percentage = Math.min((elapsed / totalSeconds) * 100, 100);
        console.log(`📊 Progreso: ${elapsed}/${totalSeconds} segundos (${percentage.toFixed(1)}%)`);
        
        if (elapsed >= totalSeconds) {
            clearInterval(progressInterval);
        }
    }, interval * 1000);
}

  async cleanup(): Promise<void> {
    try {
      if (this.browser) {
        await this.browser.close();
      }
      Logger.info('🧹 Recursos liberados');
    } catch (error) {
      Logger.error(`❌ Error en cleanup: ${error}`);
    }
  }
}