import { cosine, HashEmbedder } from "@webassist/ai-core";

export interface QuestionCandidate {
  id: string;
  question: string;
  createdAt: string;
}

export interface QuestionCluster {
  id: string;
  question: string;
  ids: string[];
  count: number;
  latestAt: string;
  examples: string[];
}

interface ClusterAccumulator {
  candidates: QuestionCandidate[];
  sum: number[];
}

const embedder = new HashEmbedder();

export async function clusterQuestions(
  candidates: readonly QuestionCandidate[],
  threshold = 0.62,
): Promise<QuestionCluster[]> {
  const sorted = [...candidates].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!sorted.length) return [];

  const vectors = await embedder.embed(sorted.map(candidate => candidate.question));
  const clusters: ClusterAccumulator[] = [];

  sorted.forEach((candidate, index) => {
    const vector = vectors[index];
    if (!vector) return;

    let bestCluster: ClusterAccumulator | undefined;
    let bestScore = threshold;
    for (const cluster of clusters) {
      const score = cosine(vector, cluster.sum);
      if (score >= bestScore) {
        bestCluster = cluster;
        bestScore = score;
      }
    }

    if (bestCluster) {
      bestCluster.candidates.push(candidate);
      vector.forEach((value, dimension) => {
        bestCluster.sum[dimension] = (bestCluster.sum[dimension] ?? 0) + value;
      });
    } else {
      clusters.push({ candidates: [candidate], sum: [...vector] });
    }
  });

  return clusters
    .map(cluster => {
      const examples = [...new Set(cluster.candidates.map(candidate => candidate.question))].slice(0, 3);
      return {
        id: cluster.candidates[0]!.id,
        question: cluster.candidates[0]!.question,
        ids: cluster.candidates.map(candidate => candidate.id),
        count: cluster.candidates.length,
        latestAt: cluster.candidates[0]!.createdAt,
        examples,
      };
    })
    .sort((a, b) => b.count - a.count || b.latestAt.localeCompare(a.latestAt));
}
