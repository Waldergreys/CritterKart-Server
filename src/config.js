'use strict';

const { readFileSync } = require('node:fs');

const isId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(value);
const isCatalogList = value => Array.isArray(value) && value.length > 0 && value.length <= 256
  && value.every(isId) && new Set(value).size === value.length;

function loadCatalog(filename) {
  const data = JSON.parse(readFileSync(filename, 'utf8').replace(/^\uFEFF/, ''));
  if (!data || !isId(data.revision) || !isCatalogList(data.trackIds) || !isCatalogList(data.pilotIds)) {
    throw new Error('Catálogo inválido. Forneça revision, trackIds e pilotIds únicos.');
  }
  const trackIds = data.trackIds.filter(id => id !== 'grand-final');
  if (!trackIds.length) throw new Error('O catálogo precisa de pelo menos uma pista de lobby.');
  return { revision: data.revision, trackIds, pilotIds: data.pilotIds };
}

function createRoomConfigValidator(trackIds) {
  const allowedTracks = new Set(trackIds);
  allowedTracks.delete('grand-final');
  const fields = ['trackId', 'physics', 'difficulty', 'laps', 'items'];

  return config => config !== null && typeof config === 'object' && !Array.isArray(config)
    && Object.keys(config).length === fields.length
    && fields.every(field => Object.hasOwn(config, field))
    && isId(config.trackId) && allowedTracks.has(config.trackId)
    && ['classic', 'ctr', 'arcade'].includes(config.physics)
    && ['easy', 'normal', 'hard', 'expert'].includes(config.difficulty)
    && Number.isInteger(config.laps) && config.laps >= 1 && config.laps <= 99
    && typeof config.items === 'boolean';
}

function integer(env, key, defaultValue, max) {
  if (env[key] === undefined) return defaultValue;
  if (!/^[0-9]+$/.test(env[key])) throw new Error(`${key} deve ser inteiro.`);
  const value = Number(env[key]);
  if (value < 1 || value > max) throw new Error(`${key} deve estar entre 1 e ${max}.`);
  return value;
}

function loadConfig(env) {
  if (!/^[a-fA-F0-9]{64}$/.test(env.CK_HOST_KEY ?? '')) {
    throw new Error('CK_HOST_KEY deve conter 64 caracteres hexadecimais gerados aleatoriamente.');
  }
  if (!env.CK_CATALOG_FILE) throw new Error('Defina CK_CATALOG_FILE com o caminho do catálogo.');
  return {
    bind: env.CK_BIND ?? '127.0.0.1',
    port: integer(env, 'CK_PORT', 8080, 65535),
    maxRooms: integer(env, 'CK_MAX_ROOMS', 1, 32),
    maxSockets: integer(env, 'CK_MAX_SOCKETS', 32, 256),
    hostKey: env.CK_HOST_KEY,
    catalog: loadCatalog(env.CK_CATALOG_FILE)
  };
}

module.exports = { createRoomConfigValidator, loadCatalog, loadConfig };
