import {describe, expect, it} from 'vitest'

import pl from '../locales/pl.json'
import en from '../locales/en.json'
import de from '../locales/de.json'
import es from '../locales/es.json'
import fr from '../locales/fr.json'
import it_ from '../locales/it.json'

type Tree = {[key: string]: string | Tree}

const locales: Record<string, Tree> = {pl, en, de, es, fr, it: it_}

const flatten = (tree: Tree, prefix = ''): Record<string, string> =>
  Object.entries(tree).reduce<Record<string, string>>((acc, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return typeof value === 'string'
      ? {...acc, [path]: value}
      : {...acc, ...flatten(value, path)}
  }, {})

// Grammar-only map read as an i18next context (see formatChangeDay.ts):
// locales without gender agreement leave it out, and '' means "no context"
const GRAMMAR_ONLY = 'rose.changeDay.gender.'

// i18next suffixes: plural (_one, _ordinal_other, ...) and the gender
// contexts (_m, _f). A locale may express a pl key through any of these
// forms of the same base key, since i18next falls back between them.
const SUFFIX = /(_ordinal)?_(zero|one|two|few|many|other)$|_(m|f)$/
const baseKey = (path: string) => path.replace(SUFFIX, '')

// Intentionally empty: the default intention has no description
const EMPTY_BY_DESIGN = new Set(['prayer.default.description'])

// Every key path of every locale, so a key added outside pl is checked too
// (pl is the source locale, so this covers every pl key as well)
const allKeys = [
  ...new Set(
    Object.values(locales).flatMap((tree) => Object.keys(flatten(tree))),
  ),
]

describe('locale parity', () => {
  it('every locale has every key that any locale has', () => {
    for (const [lang, tree] of Object.entries(locales)) {
      const keys = Object.keys(flatten(tree))
      const bases = new Set(keys.map(baseKey))
      const missing = allKeys.filter(
        (path) =>
          !path.startsWith(GRAMMAR_ONLY) &&
          !keys.includes(path) &&
          !bases.has(baseKey(path)),
      )
      expect({lang, missing}).toEqual({lang, missing: []})
    }
  })

  it('no locale has an empty string', () => {
    for (const [lang, tree] of Object.entries(locales)) {
      const empty = Object.entries(flatten(tree))
        .filter(([path, value]) => value.trim() === '')
        .map(([path]) => path)
        .filter(
          (path) =>
            !path.startsWith(GRAMMAR_ONLY) && !EMPTY_BY_DESIGN.has(path),
        )
      expect({lang, empty}).toEqual({lang, empty: []})
    }
  })
})
