#!/usr/bin/env node

/**
 * Script de conversion CSV format A → format B
 * Usage : node scripts/convert-csv.js "chemin/vers/fichier.csv"
 * Sortie : archive/archive-converti.csv
 */

const fs = require('fs');
const path = require('path');

// ─── Récupération du fichier source ─────────────────────────────────────────
const inputFile = process.argv[2];
if (!inputFile) {
  console.error('❌  Merci de fournir le chemin du fichier CSV à convertir.');
  console.error('    Usage : node scripts/convert-csv.js "chemin/vers/fichier.csv"');
  process.exit(1);
}

if (!fs.existsSync(inputFile)) {
  console.error(`❌  Fichier introuvable : ${inputFile}`);
  process.exit(1);
}

// ─── Lecture du fichier source ──────────────────────────────────────────────
const raw = fs.readFileSync(inputFile, 'utf-8');
const lines = raw.split(/\r?\n/).filter(l => l.trim() !== '');

// ─── Expression régulière de parsing ────────────────────────────────────────
// Chaque ligne :  "dd/mm dd/mm DESCRIPTION VARIABLE MONTANT $"
// Le montant peut être négatif et contenir un espace de milliers.
// Regex : capture les 2 dates, la description, puis le montant
const LINE_REGEX = /^"(\d{2}\/\d{2})\s+(\d{2}\/\d{2})\s+(.+?)\s+(-?\d{1,3}(?:\s\d{3})*,\d{2})\s+\$"$/;

// ─── Fonctions utilitaires ──────────────────────────────────────────────────

/**
 * Convertit une date jj/mm en mm/jj/2025
 * Ex: "05/01" → "01/05/2025"
 */
function convertDate(ddmm) {
  const [day, month] = ddmm.split('/');
  return `${month}/${day}/2025`;
}

/**
 * Convertit un montant :
 *   - retire l'espace de milliers
 *   - remplace la virgule par un point
 *   - inverse le signe
 *   - formate avec 2 décimales
 * Ex: "-2 591,66 $" → "2591.66"
 *     "9,33 $"  → "-9.33"
 */
function convertAmount(raw) {
  // Nettoyage : retirer les espaces (milliers) et remplacer virgule par point
  let cleaned = raw.replace(/\s/g, '').replace(',', '.');
  const value = parseFloat(cleaned);
  const inverted = -value;
  return inverted.toFixed(2);
}

// ─── Conversion ─────────────────────────────────────────────────────────────
const outputLines = [];

for (const line of lines) {
  const match = line.match(LINE_REGEX);
  if (!match) {
    console.warn(`⚠️  Ligne ignorée (format non reconnu) : ${line.substring(0, 80)}...`);
    continue;
  }

  const [, /* date1Raw */ , /* date2Raw (ignorée) */ , description, amountRaw] = match;
  // match[1] = date1, match[2] = date2, match[3] = description, match[4] = montant

  const dateConverted = convertDate(match[1]);
  const amountConverted = convertAmount(amountRaw);

  // Description entourée de guillemets car elle peut contenir des virgules
  outputLines.push(`${dateConverted},"${description.trim()}",${amountConverted}`);
}

// ─── Écriture du fichier de sortie ──────────────────────────────────────────
const archiveDir = path.resolve(__dirname, '..', 'archive');
if (!fs.existsSync(archiveDir)) {
  fs.mkdirSync(archiveDir, { recursive: true });
}

const outputFile = path.join(archiveDir, 'archive-converti.csv');
fs.writeFileSync(outputFile, outputLines.join('\n') + '\n', 'utf-8');

console.log(`✅  Conversion terminée !`);
console.log(`    ${outputLines.length} lignes converties`);
console.log(`    Fichier : ${outputFile}`);