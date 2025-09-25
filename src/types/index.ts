export interface YouTubePlayerConfig {
  headless: boolean;
  slowMo: number;
}


export interface LoggerInterface {
  info(message: string): void;
  error(message: string): void;
  warn(message: string): void;
}

export interface VideoInfo {
  duration: number;
    views?: string;
    url: string;
    title?: string;
    channel?: string;
    likes?: string;
    description?: string;
}



