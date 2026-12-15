declare module '@nlpjs/neural' {
  type Scores = Record<string, number>;
  export class NeuralNetwork {
    constructor(options: { iterations: number; errorThresh: number });
    train(samples: { input: Scores; output: Scores }[]): void;
    run(input: Scores): Scores;
  }
}
