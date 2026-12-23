// Tipos comuns do núcleo (v2). As regras vieram do Farol, que é JS: muitos dados são
// objetos abertos (linhas do TOA, bases guardadas). Estes nomes deixam isso explícito.

/** Dicionário de texto -> valor (o "const x = {}" do Farol usado como mapa). */
export type Dicionario<T = any> = Record<string, T>;
