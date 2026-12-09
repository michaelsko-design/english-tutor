import { describe, expect, it, vi } from 'vitest';
import { AzureTtsError, buildSsml, escapeXml, hasEnglishLexiconWord, readAzureConfig, synthesize } from './azureTts';

describe('escapeXml', () => {
  it('escapes every XML special character', () => {
    expect(escapeXml(`Tom & "Jerry" <it's>`)).toBe('Tom &amp; &quot;Jerry&quot; &lt;it&apos;s&gt;');
  });
});

describe('buildSsml', () => {
  it('uses the voice, the speed and a leading break', () => {
    const ssml = buildSsml('Hi & bye', 'female', 'slow');
    expect(ssml).toContain('<voice name="en-US-AvaNeural">');
    expect(ssml).toContain('<break time="200ms"/>');
    expect(ssml).toContain('<prosody rate="-30%">Hi &amp; bye</prosody>');
  });

  it('uses a render voice in place of the live one when given', () => {
    const ssml = buildSsml('cat', 'female', 'normal', 'en-US-AvaNeural');
    expect(ssml).toContain('<voice name="en-US-AvaNeural">');
    expect(ssml).toContain('<prosody rate="-8%">cat</prosody>');
  });

  it('says a lone letter by its name in IPA, at the normal speed, never spelled out', () => {
    const ssml = buildSsml('[letter:d]', 'female', 'slow');
    expect(ssml).toContain('<prosody rate="-8%"><phoneme alphabet="ipa" ph="diː">D</phoneme></prosody>');
    expect(ssml).not.toContain('say-as');
  });

  it('says a lone vowel as a short word', () => {
    expect(buildSsml('[letter:a]', 'female', 'normal')).toContain(
      '<prosody rate="-20%"><phoneme alphabet="ipa" ph="ˈeːɪj">A</phoneme>.</prosody>',
    );
    expect(buildSsml('[letter:o]', 'female', 'normal')).toContain('<prosody rate="-8%">Oh.</prosody>');
    expect(buildSsml('[letter:o]', 'female', 'normal')).not.toContain('<phoneme');
  });

  it('says each letter of a two-letter token as its own name', () => {
    expect(buildSsml('[letter:sh]', 'female', 'normal')).toContain(
      '<phoneme alphabet="ipa" ph="ɛs">S</phoneme> <phoneme alphabet="ipa" ph="eɪtʃ">H</phoneme>',
    );
  });

  it('reads Hebrew with the multilingual voice and switches to English for English words', () => {
    const ssml = buildSsml('מעולה! cat פירושו "חתול".', 'he-female', 'normal');
    expect(ssml).toContain('xml:lang="he-IL"><voice name="en-US-AvaMultilingualNeural">');
    expect(ssml).toContain('<lang xml:lang="he-IL"><prosody rate="-8%">מעולה! </prosody></lang>');
    expect(ssml).toContain('<lang xml:lang="en-US"><prosody rate="-8%">cat</prosody></lang>');
    // Quotes are escaped after splitting, so "quot" is never read as an English word
    expect(ssml).toContain('&quot;חתול&quot;.');
    expect(ssml).not.toContain('<lang xml:lang="en-US"><prosody rate="-8%">quot');
  });

  it('spells out misread Hebrew words in IPA, with their pause, and leaves the rest as written', () => {
    const ssml = buildSsml('הקשב ובחר: המילה מתחילה ב-B.', 'he-female', 'normal');
    expect(ssml).toContain('<phoneme alphabet="ipa" ph="hak.ˈʃev">הקשב</phoneme>');
    expect(ssml).toContain('<phoneme alphabet="ipa" ph="uv.ˈχaʁ">ובחר</phoneme>');
    expect(ssml).toContain('<phoneme alphabet="ipa" ph="be">ב-</phoneme><break time="50ms"/>');
    expect(ssml).toContain(': המילה מתחילה ');
  });

  it("says a gender-tagged line in the learner's form, and never reads the tag", () => {
    const boy = buildSsml('[to:boy] מעולה! בנית את המילה cat', 'he-female', 'normal');
    expect(boy).toContain('<phoneme alphabet="ipa" ph="ba.ˈni.ta">בנית</phoneme>');
    expect(boy).not.toContain('to:boy');
    expect(buildSsml('[to:girl] מעולה! בנית את המילה cat', 'he-female', 'normal')).toContain('ph="ba.ˈnit"');
  });

  it('says the letter Z as "zed", alone and inside English, and other letters as before', () => {
    expect(buildSsml('[letter:z]', 'female', 'normal')).toContain('<phoneme alphabet="ipa" ph="zɛd">Z</phoneme>');
    expect(buildSsml('Z is for zebra.', 'female', 'normal')).toContain('<phoneme alphabet="ipa" ph="zɛd">Z</phoneme> is for zebra.');
  });

  it('says sukkah the Israeli way, in English and inside Hebrew', () => {
    expect(buildSsml('Where is the Sukkah?', 'female', 'normal')).toContain('the <phoneme alphabet="ipa" ph="suːˈkɑː">Sukkah</phoneme>?');
    expect(buildSsml('two sukkahs', 'female', 'slow')).toContain('<phoneme alphabet="ipa" ph="suːˈkɑːz">sukkahs</phoneme>');
    expect(buildSsml('המילה היא sukkah', 'he-female', 'normal')).toContain('ph="suːˈkɑː">sukkah</phoneme>');
    expect(hasEnglishLexiconWord('We sat in the Sukkah.')).toBe(true);
    expect(hasEnglishLexiconWord('Sukkot is a holiday.')).toBe(false);
    expect(buildSsml('[letter:b]', 'female', 'normal')).toContain('<say-as interpret-as="characters">B</say-as>');
    expect(buildSsml('A cat and I', 'female', 'normal')).not.toContain('<phoneme');
    expect(buildSsml('zebra and Zz', 'female', 'normal')).not.toContain('<phoneme');
  });

  it('never spells out English clips', () => {
    expect(buildSsml('Listen and choose.', 'female', 'normal')).not.toContain('<phoneme');
  });
});

describe('readAzureConfig', () => {
  it('needs both a key and a plain region name', () => {
    expect(readAzureConfig({ AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'westeurope' })).toEqual({
      key: 'k',
      region: 'westeurope',
    });
    expect(readAzureConfig({ AZURE_SPEECH_KEY: 'k' })).toBeNull();
    expect(readAzureConfig({ AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'evil.com/x' })).toBeNull();
  });
});

describe('synthesize', () => {
  const config = { key: 'secret', region: 'westeurope' };

  it('posts SSML to the region endpoint and returns the audio', async () => {
    const fetchImpl = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }));
    const audio = await synthesize('cat', 'female', 'normal', config, 1000, fetchImpl as typeof fetch);
    expect(audio.byteLength).toBe(3);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://westeurope.tts.speech.microsoft.com/cognitiveservices/v1');
    expect((init.headers as Record<string, string>)['Ocp-Apim-Subscription-Key']).toBe('secret');
  });

  it("throws Azure's status on failure", async () => {
    const fetchImpl = vi.fn(async () => new Response('', { status: 429 }));
    await expect(synthesize('cat', 'female', 'normal', config, 1000, fetchImpl as typeof fetch)).rejects.toMatchObject(
      new AzureTtsError('Azure TTS failed with status 429', 429),
    );
  });
});
