export const tomlPath = "xmit.toml";
export const jsonPath = "xmit.json";
export type ConfigPath = typeof tomlPath | typeof jsonPath;

export function isConfigPath(path: string): path is ConfigPath {
  return path === tomlPath || path === jsonPath;
}
