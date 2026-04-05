import { Pinecone } from "@pinecone-database/pinecone";
import OpenAI from "openai";
import { logger } from "../utils/logger";

let pineconeIndex: ReturnType<Pinecone["index"]> | null = null;
let openaiClient: OpenAI | null = null;

function getPineconeIndex() {
  if (!pineconeIndex) {
    const apiKey = process.env.PINECONE_API_KEY;
    if (!apiKey) {
      logger.warn("PINECONE_API_KEY not set — vector search disabled");
      return null;
    }
    const pc = new Pinecone({ apiKey });
    pineconeIndex = pc.index(process.env.PINECONE_INDEX || "cinesage-movies");
  }
  return pineconeIndex;
}

function getOpenAI() {
  if (!openaiClient) {
    openaiClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return openaiClient;
}

// --- Generate embedding for text ---
async function generateEmbedding(text: string): Promise<number[]> {
  const openai = getOpenAI();
  const response = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: text,
    dimensions: 1536,
  });
  return response.data[0].embedding;
}

// --- Upsert movie embeddings ---
async function upsertMovies(
  movies: {
    tmdbId: number;
    title: string;
    overview: string;
    genres: string[];
    keywords: string[];
    year: string;
    voteAverage: number;
  }[]
): Promise<void> {
  const index = getPineconeIndex();
  if (!index) return;

  const batchSize = 100;

  for (let i = 0; i < movies.length; i += batchSize) {
    const batch = movies.slice(i, i + batchSize);

    const vectors = await Promise.all(
      batch.map(async (movie) => {
        const text = `${movie.title}. ${movie.overview}. Genres: ${movie.genres.join(", ")}. Keywords: ${movie.keywords.join(", ")}`;
        const embedding = await generateEmbedding(text);
        return {
          id: `movie-${movie.tmdbId}`,
          values: embedding,
          metadata: {
            tmdbId: movie.tmdbId,
            title: movie.title,
            genres: movie.genres,
            year: movie.year,
            voteAverage: movie.voteAverage,
          },
        };
      })
    );

    await index.upsert(vectors);
    logger.info(`Upserted batch ${i / batchSize + 1} (${vectors.length} movies)`);
  }
}

// --- Query similar movies by text ---
async function querySimilar(
  query: string,
  topK = 10,
  filter?: Record<string, unknown>
): Promise<
  {
    tmdbId: number;
    title: string;
    score: number;
    genres: string[];
    year: string;
    voteAverage: number;
  }[]
> {
  const index = getPineconeIndex();
  if (!index) return [];

  const embedding = await generateEmbedding(query);

  const results = await index.query({
    vector: embedding,
    topK,
    includeMetadata: true,
    filter,
  });

  return (results.matches || []).map((match) => ({
    tmdbId: (match.metadata?.tmdbId as number) || 0,
    title: (match.metadata?.title as string) || "",
    score: match.score || 0,
    genres: (match.metadata?.genres as string[]) || [],
    year: (match.metadata?.year as string) || "",
    voteAverage: (match.metadata?.voteAverage as number) || 0,
  }));
}

export const pineconeService = {
  generateEmbedding,
  upsertMovies,
  querySimilar,
};
