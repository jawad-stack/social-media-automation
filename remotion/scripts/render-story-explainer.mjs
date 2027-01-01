#!/usr/bin/env node
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openBrowser } from '@remotion/renderer';
import { synthesizeNarrationWithWordTimings } from '../src/utils/ttsWordSync.mjs';
import {
  generateElectronicBeatWav,
  generatePopWav,
  generateWhooshWav,
} from '../src/audio/synthAudio.mjs';
import { buildStoryExplainerHtml } from '../src/story-explainer/buildStoryHtml.mjs';
import {
  buildSegmentsFromPayload,
  parseArgs,
  resolveLocalBrowserExecutable,
  runFfmpegFramePipeline,
} from '../src/utils/browserPipeline.mjs';

async function main() {
  const args = parseArgs(process.argv);
  if (!args.input || !args.out) {
    throw new Error(
      'Usage: node scripts/render-story-explainer.mjs --input <payload.json> --out <output.mp4>'
    );
  }

  const inputRaw = await fs.readFile(path.resolve(args.input), 'utf8');
  const payload = JSON.parse(inputRaw);
  const script = payload.videoScript || payload || {};
  const enableTts = payload.enableTts !== false && script.enableTts !== false;
  const language = payload.language || script.language || 'EN';
  const fps = 30;

  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'story-explainer-render-'));
  let browser = null;

  try {
    const illustrations = Array.isArray(script.agentIllustrations) ? script.agentIllustrations : [];
    const illBySlot = new Map(illustrations.map((i) => [i.slotKey, i.svgMarkup]));

    const rawSegments = buildSegmentsFromPayload(payload).map((seg, idx) => {
      if (idx === 0) {
        return {
          ...seg,
          customSvg: illBySlot.get('hook') || '',
        };
      }
      if (idx > 0 && idx <= (script.scenes || []).length) {
        const rawScene = script.scenes[idx - 1];
        return {
          ...seg,
          headline: rawScene?.headline || rawScene?.heading || seg.headline,
          eyebrow: rawScene?.badge || seg.eyebrow,
          stat: rawScene?.visualCodeOrStat || seg.stat,
          storyMode: rawScene?.storyMode || seg.storyMode,
          requestLabel: rawScene?.requestLabel || '',
          responseLabel: rawScene?.responseLabel || '',
          customSvg: illBySlot.get(`scene-${idx - 1}`) || '',
        };
      }
      return seg;
    });

    const ttsInput = rawSegments.map((seg, idx) => ({
      id: `seg-${idx}`,
      voiceover: seg.narrationText,
      fallbackDurationSec: seg.defaultDurationSec,
    }));

    const voicedResults = await synthesizeNarrationWithWordTimings(ttsInput, workDir, {
      language,
      enableTts,
    });

    let cursor = 0;
    const compiledSegments = rawSegments.map((seg, idx) => {
      const voice = voicedResults[idx] || {};
      const segDur = Math.max(2.0, Number(voice.durationSec || seg.defaultDurationSec || 4));
      const start = cursor;
      const end = start + segDur;
      cursor = end;
      return {
        ...seg,
        start,
        end,
        duration: segDur,
        audioFile: voice.audioFile || null,
        wordTimings: Array.isArray(voice.wordTimings) ? voice.wordTimings : [],
      };
    });

    const totalDurationSec = Math.max(8, cursor);
    const bgmPath = path.join(workDir, 'bgm.wav');
    const whooshPath = path.join(workDir, 'whoosh.wav');
    const popPath = path.join(workDir, 'pop.wav');
    await Promise.all([
      generateElectronicBeatWav(bgmPath, totalDurationSec + 0.5),
      generateWhooshWav(whooshPath),
      generatePopWav(popPath),
    ]);

    const gsapPath = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '../src/bang-motion/gsap.min.js'
    );
    const gsapSource = await fs.readFile(gsapPath, 'utf8');

    const aspectRatio = payload.aspectRatio || script.aspectRatio || '9:16';
    const isLandscape = aspectRatio === '16:9';
    const stageWidth = isLandscape ? 1280 : 720;
    const stageHeight = isLandscape ? 720 : 1280;

    const html = buildStoryExplainerHtml({
      segments: compiledSegments,
      brandName: payload.brandName || 'Jawad Iqbal',
      brandSubtitle: payload.brandSubtitle || '',
      brandType: payload.brandType || 'PERSONAL',
      eyebrow: script.eyebrow || 'TECH STORY',
      videoTitle: script.videoTitle || payload.brandName || '',
      highlightPhrase: script.highlightPhrase || '',
      subtitle: script.subtitle || '',
      outroCta: script.outroCta || 'Comment your pick below!',
      engagementQuestion: script.engagementQuestion || script.outroCta || '',
      vsTopLabel: script.vsTopLabel,
      vsTopPros: script.vsTopPros,
      vsTopFailStamp: script.vsTopFailStamp,
      vsBottomLabel: script.vsBottomLabel,
      vsBottomConStamp: script.vsBottomConStamp,
      proofUrl: script.proofUrl,
      proofExcerpt: script.proofExcerpt,
      proofHighlight: script.proofHighlight,
      themeTokens: script.themeTokens || null,
      thumbnailSvg: script.thumbnailSvg || '',
      totalDurationSec,
      aspectRatio,
      gsapSource,
    });

    const htmlPath = path.join(workDir, 'story.html');
    await fs.writeFile(htmlPath, html, 'utf8');

    const browserExecutable = await resolveLocalBrowserExecutable();
    browser = await openBrowser('chrome', {
      ...(browserExecutable ? { browserExecutable } : {}),
      forceDeviceScaleFactor: 1.5,
      chromiumOptions: {
        enableMultiProcessOnLinux: true,
        gl: browserExecutable ? 'angle' : 'swangle',
        flags: browserExecutable
          ? {}
          : {
              'enable-unsafe-swiftshader': true,
              'disable-gpu-sandbox': true,
              'ignore-gpu-blocklist': true,
            },
      },
    });
    const page = await browser.newPage({});
    await page.setViewport({ width: stageWidth, height: stageHeight, deviceScaleFactor: 1.5 });
    await page.goto({ url: pathToFileURL(htmlPath).href, timeout: 30000 });

    const outPath = path.resolve(args.out);
    await fs.mkdir(path.dirname(outPath), { recursive: true });

    const audioTracks = compiledSegments.filter((s) => Boolean(s.audioFile));
    const sfxTriggersSec = compiledSegments.slice(1).map((s) => s.start);

    await runFfmpegFramePipeline({
      page,
      durationSec: totalDurationSec,
      fps,
      width: stageWidth,
      height: stageHeight,
      seekExpressionFn: (t) => `window.STORY_EXPLAINER && window.STORY_EXPLAINER.seek(${t});`,
      outPath,
      audioTracks,
      sfxWhooshPath: whooshPath,
      sfxPopPath: popPath,
      sfxTriggersSec,
      bgmPath,
    });

    const stat = await fs.stat(outPath);
    console.log(
      JSON.stringify({
        ok: true,
        outputPath: outPath,
        sizeBytes: stat.size,
        fps,
        sceneCount: compiledSegments.length,
        estimatedDurationSec: Math.round(totalDurationSec),
        renderEngine: 'STORY_EXPLAINER_GH_ACTIONS',
      })
    );
  } finally {
    if (browser) await browser.close({ silent: true }).catch(() => {});
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
