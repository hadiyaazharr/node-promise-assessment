export interface TitleResult {
  url: string;
  title: string | null;
  error?: string;
}

export type FetchTitleCallback = (error: Error | null, result?: TitleResult) => void;