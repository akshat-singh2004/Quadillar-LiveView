import asyncio
import json
import os
from pathlib import Path
import edge_tts

OUT_DIR = Path("public/audio/cinema")

NARRATOR_VOICE = "en-US-AndrewMultilingualNeural"  # Same expressive male narrator for BOTH EN & Hinglish!
QUADMAX_VOICE = "en-US-AvaMultilingualNeural"      # Expressive female Quadmax AI voice for Step 10 dialogue
FIELD_HI_VOICE = "hi-IN-MadhurNeural"              # Authentic Indian field engineer (Hindi / Hinglish)
FIELD_EN_VOICE = "en-IN-PrabhatNeural"             # Authentic Indian field engineer (English)

CLIPS = [
    # --- ENGLISH NARRATION TRACK (12 beats) ---
    ("en/beat-01-plan.mp3", NARRATOR_VOICE, "+6%",
     "Before digging even starts, Quadillar locks the 3D plan, approved drawings, and the 128.4 crore rupee budget — so everyone works off one single truth."),
    ("en/beat-02-excavate.mp3", NARRATOR_VOICE, "+6%",
     "Excavation hits 7.2 meters deep and steel rods tie in for the base slab. Edge sensors and our drone verify the exact soil dug out, with zero overbilling."),
    ("en/beat-03-b1-halt.mp3", NARRATOR_VOICE, "+6%",
     "Now watch our first live voice example. Underground in Basement B1, an engineer spots a shifted waterproof seal. Watch as we tap the phone mic and dictate it in Hinglish — pausing the pour on site immediately."),
    ("en/b1-after.mp3", NARRATOR_VOICE, "+6%",
     "Done! Quadillar understood the Hinglish voice note in seconds, locked Basement B1 in 3D, and stopped a future leak before concrete buried it."),
    ("en/beat-04-plinths.mp3", NARRATOR_VOICE, "+6%",
     "Once the repair passes ultrasound inspection, the hold clears automatically. Twenty-two ground beams drop into place one by one, and the tower crane rises."),
    ("en/beat-05-superstructure.mp3", NARRATOR_VOICE, "+6%",
     "Now watch the tower climb floor by floor — steel rebar, moulds, and concrete pours — while on the right, our robotic 3D printer extrudes a hollow concrete room wall by wall, doorway and windows included."),
    ("en/beat-06-wind-lock.mp3", NARRATOR_VOICE, "+6%",
     "Suddenly, wind gusts spike to 16.4 meters per second! The crane's top sensor automatically freezes lifting and buzzes the Owner's Watch. Watch as we tap the wrist screen to lock the crane live in 3D."),
    ("en/beat-07-l4-climb.mp3", NARRATOR_VOICE, "+6%",
     "Wind drops back to safe levels, the crane resumes hoisting, the 3D-printed room gets its roof, and crews pour the wide Floor 5 overhang deck."),
    ("en/beat-08-l5-holds.mp3", NARRATOR_VOICE, "+6%",
     "Here is where Quadillar protects your money. Our drone spots hollow concrete on the Floor 5 beam while lab tests flag a weak core wall — instantly freezing 2.45 lakh rupees. Now watch the Quality Engineer tap Approve Fix on the phone to turn Floor 5 green and unlock payout."),
    ("en/beat-09-steel-audit.mp3", NARRATOR_VOICE, "+6%",
     "Now watch our second live voice example at the North Gate. A steel truck arrives 560 kilograms underweight. Watch as the supervisor taps the mic and reports it in Hindi — triggering the 3D gate alarm and deducting 72,800 rupees automatically."),
    ("en/gate-after.mp3", NARRATOR_VOICE, "+6%",
     "Just like that, the North Gate alarm fired in 3D and 72,800 rupees were cut straight from the bill — zero material leakage."),
    ("en/beat-09b-quadmax.mp3", NARRATOR_VOICE, "+6%",
     "And whenever you want answers without digging through spreadsheets, just pull up Quadmax AI by voice."),
    ("en/quadmax-q.mp3", NARRATOR_VOICE, "+4%",
     "Quadmax, what is blocking R A Bill 06 right now, and what is the steel deviation at the North Gate?"),
    ("en/quadmax-a.mp3", QUADMAX_VOICE, "+5%",
     "Project QCT HQ 01 is 68 percent complete and 2 days ahead of schedule. R A Bill 06 for 3.42 crore rupees is protected by two Floor 5 quality holds worth 2.45 lakh rupees, plus a 560 kilogram steel shortage at North Gate deducting 72,800 rupees under Clause 42. Total money protected today is 3 lakh, 17 thousand, 800 rupees."),
    ("en/beat-10-release.mp3", NARRATOR_VOICE, "+6%",
     "Once repairs pass and deductions settle, the Owner approves R A Bill 06 in one tap from their watch — and the top floors and glass facade rise smoothly."),
    ("en/beat-11-handover.mp3", NARRATOR_VOICE, "+6%",
     "Finally, the crane and temporary sensors come down, the drone finishes its final As-Built scan, and the finished headquarters hands over with a permanent 18-month proof vault and living 3D twin."),

    # --- HINGLISH NARRATION TRACK (Exact Same Expressive Male Speaker!) ---
    # Devanagari for Hindi words guarantees authentic pronunciation while keeping English terms crisp.
    ("hinglish/beat-01-plan.mp3", NARRATOR_VOICE, "+6%",
     "खुदाई शुरू होने से पहले ही, Quadillar आपका 3D plan, approved drawings, और 128.4 crore का budget lock कर देता है — ताकि बाद में कोई extra bill ना आ सके।"),
    ("hinglish/beat-02-excavate.mp3", NARRATOR_VOICE, "+6%",
     "Excavation 7.2 meters deep पहुँच चुकी है और foundation steel tie हो रहा है। Edge sensors और drone exact मिट्टी measure करते हैं, zero overbilling के साथ।"),
    ("hinglish/beat-03-b1-halt.mp3", NARRATOR_VOICE, "+6%",
     "अब देखिए हमारा पहला live voice example। Basement B1 में site engineer को एक shifted waterproof seal दिखती है। देखिए, phone mic tap करके वो Hinglish में बोलते हैं — और site पर pour तुरंत रुक जाता है।"),
    ("hinglish/b1-after.mp3", NARRATOR_VOICE, "+6%",
     "देखा आपने? Quadillar ने Hinglish voice note seconds में समझ लिया, 3D में Basement B1 lock कर दिया, और future leakage पहले ही रोक दी।"),
    ("hinglish/beat-04-plinths.mp3", NARRATOR_VOICE, "+6%",
     "Repair ultrasound test pass होते ही hold अपने आप green हो जाता है। बाईस ground beams एक-एक करके set होती हैं, और Tower Crane ऊपर आती है।"),
    ("hinglish/beat-05-superstructure.mp3", NARRATOR_VOICE, "+6%",
     "अब main tower floor by floor ऊपर जा रहा है — steel rebar, moulds, और concrete pour के साथ। और right side में देखिए, हमारा 3D printer nozzle एक पूरा hollow concrete room दीवार दर दीवार print कर रहा है, दरवाज़े और खिड़कियों के साथ।"),
    ("hinglish/beat-06-wind-lock.mp3", NARRATOR_VOICE, "+6%",
     "अचानक तेज़ हवा 16.4 meters per second पर पहुँच गई! Crane का top sensor lifting तुरंत lock कर देता है और Owner की Watch पर alert भेजता है। देखिए, Watch tap करते ही 3D site पर crane control हो जाती है।"),
    ("hinglish/beat-07-l4-climb.mp3", NARRATOR_VOICE, "+6%",
     "हवा safe होते ही crane फिर से चालू हो जाती है, 3D-printed room की छत लग जाती है, और Floor 5 का wide overhang deck pour होता है।"),
    ("hinglish/beat-08-l5-holds.mp3", NARRATOR_VOICE, "+6%",
     "यहाँ Quadillar आपका पैसा बचाता है। Drone Floor 5 beam में hollow concrete पकड़ता है और lab test weak core wall flag करता है — तुरंत 2.45 lakh rupees freeze हो जाते हैं। अब देखिए, Quality Engineer phone पर Approve Fix tap करते हैं, Floor 5 green होता है, और Office PC पर payment unlock हो जाती है।"),
    ("hinglish/beat-09-steel-audit.mp3", NARRATOR_VOICE, "+6%",
     "अब देखिए दूसरा live voice example, North Gate पर। एक steel truck 560 kilo कम वज़न के साथ आया है। देखिए, supervisor mic tap करके Hindi में report करते हैं — 3D gate alarm बजता है और 72,800 rupees अपने आप कट जाते हैं।"),
    ("hinglish/gate-after.mp3", NARRATOR_VOICE, "+6%",
     "बिल्कुल instant — 3D North Gate alarm चला और Billing PC पर 72,800 rupees की penalty अपने आप लग गई, zero material leakage।"),
    ("hinglish/beat-09b-quadmax.mp3", NARRATOR_VOICE, "+6%",
     "और जब भी आपको बिना spreadsheets खोले project का exact status चाहिए, बस आवाज़ से Quadmax AI को बुलाइए।"),
    ("hinglish/quadmax-q.mp3", NARRATOR_VOICE, "+4%",
     "Quadmax, अभी RA Bill 06 क्यों रुका हुआ है, और North Gate पर steel का कितना deviation है?"),
    ("hinglish/quadmax-a.mp3", QUADMAX_VOICE, "+5%",
     "Project QCT HQ 01 अभी 68 percent complete है और schedule से 2 दिन आगे है। 3.42 crore के RA Bill 06 पर Floor 5 के दो quality holds में 2.45 lakh rupees रुके हैं, और North Gate पर 560 kilo कम steel की वजह से Clause 42 के तहत 72,800 rupees की कटौती लगी है। आज कुल 3 lakh, 17 thousand, 800 rupees सुरक्षित हैं।"),
    ("hinglish/beat-10-release.mp3", NARRATOR_VOICE, "+6%",
     "Repairs pass होते ही और penalty adjust होते ही, Owner अपनी Watch से एक tap में RA Bill 06 release करते हैं — और ऊपर के floors और glass facade तैयार हो जाते हैं।"),
    ("hinglish/beat-11-handover.mp3", NARRATOR_VOICE, "+6%",
     "अंत में crane और temporary sensors हट जाते हैं, drone final As-Built scan पूरा करता है, और तैयार headquarters आपको 18 महीने के complete proof vault और living 3D twin के साथ handover होता है।"),

    # --- LIVE FIELD VOICE INGRESS CLIPS (Authentic Indian Field Engineer & Gate Supervisor) ---
    ("ingress/b1-hinglish.mp3", FIELD_HI_VOICE, "+6%",
     "बेसमेंट B1 ग्रिड A-1 का waterproof seal 18 millimeter shift हो गया है। Concrete pour तुरंत hold करो और re-weld schedule करो।"),
    ("ingress/b1-hi.mp3", FIELD_HI_VOICE, "+6%",
     "बेसमेंट बी वन ग्रिड ए वन की वाटरप्रूफ सील 18 मिलीमीटर खिसक गई है। कंक्रीट डालना तुरंत रोकें और री-वेल्डिंग करें।"),
    ("ingress/b1-en.mp3", FIELD_EN_VOICE, "+6%",
     "Basement B1 Grid A-1 waterproof seal shifted by 18 millimeters. Hold the concrete pour immediately and schedule re-welding."),
    ("ingress/gate-hi.mp3", FIELD_HI_VOICE, "+6%",
     "नॉर्थ गेट ट्रक डब्ल्यू बी जीरो छह जीरो आठ में 560 किलो सरिया कम निकला है। एंट्री रोकें और बिल से 72,800 रुपये की कटौती लगाएं।"),
    ("ingress/gate-hinglish.mp3", FIELD_HI_VOICE, "+6%",
     "North Gate truck WB 0608 में 560 kilo TMT steel कम निकला है। Entry hold करो और RA Bill 06 से 72,800 रुपये penalty काटो।"),
    ("ingress/gate-en.mp3", FIELD_EN_VOICE, "+6%",
     "North Gate truck WB 0608 is 560 kilograms short on steel rods. Hold gate entry and deduct 72,800 rupees penalty on RA Bill 06."),
]

async def try_save(rel_path, voice, rate, text, attempts=3, base_sleep=3.0, timeout_s=25.0):
    target = OUT_DIR / rel_path
    target.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(attempts):
        try:
            comm = edge_tts.Communicate(text=text, voice=voice, rate=rate)
            await asyncio.wait_for(comm.save(str(target)), timeout=timeout_s)
            if target.exists() and target.stat().st_size > 1500:
                return target.stat().st_size
        except Exception as e:
            if target.exists() and target.stat().st_size <= 1500:
                target.unlink(missing_ok=True)
            wait_s = base_sleep * (attempt + 1)
            print(f"  [RETRY {attempt + 1}/{attempts}] {rel_path} ({voice}) -> {type(e).__name__} (sleep {wait_s:.0f}s)", flush=True)
            await asyncio.sleep(wait_s)
    return 0

async def gen_one(idx, total, rel_path, voice, rate, text):
    target = OUT_DIR / rel_path
    if target.exists() and target.stat().st_size > 1500:
        sz = target.stat().st_size
        print(f"  [SKIP {idx:02d}/{total}] {rel_path} ({sz} B)", flush=True)
        return (rel_path, sz, True)
    sz = await try_save(rel_path, voice, rate, text, attempts=3, base_sleep=3.0)
    if sz > 0:
        print(f"  [OK   {idx:02d}/{total}] {rel_path} ({sz} B)", flush=True)
        await asyncio.sleep(1.1)
        return (rel_path, sz, True)
    print(f"  [DEFER {idx:02d}/{total}] {rel_path} -> queuing cooldown pass", flush=True)
    return (rel_path, 0, False)

async def main():
    total = len(CLIPS)
    print(f"Pass 1: checking/generating {total} neural MP3 clips...", flush=True)
    results = {}
    deferred = []
    for i, (rel, voice, rate, text) in enumerate(CLIPS, 1):
        path, sz, ok = await gen_one(i, total, rel, voice, rate, text)
        results[path] = sz
        if not ok:
            deferred.append((path, voice, rate, text))

    if deferred:
        print(f"Pass 2: cooling down 12s before retrying {len(deferred)} deferred clips...", flush=True)
        await asyncio.sleep(12.0)
        still_bad = []
        for rel, voice, rate, text in deferred:
            sz = await try_save(rel, voice, rate, text, attempts=3, base_sleep=5.0, timeout_s=30.0)
            if sz > 0:
                results[rel] = sz
                print(f"  [OK-P2] {rel} ({sz} B)", flush=True)
                await asyncio.sleep(1.8)
            else:
                still_bad.append((rel, voice, rate, text))

        for rel, _voice, rate, text in still_bad:
            fallback_voice = FIELD_HI_VOICE if rel.startswith("ingress/") else "en-IN-PrabhatNeural"
            sz = await try_save(rel, fallback_voice, rate, text, attempts=2, base_sleep=4.0, timeout_s=25.0)
            if sz > 0:
                results[rel] = sz
                print(f"  [FALLBACK] {rel} via {fallback_voice} ({sz} B)", flush=True)
            else:
                print(f"  [WARN] {rel} still unavailable; client timed-caption fallback will cover it", flush=True)

    ok_clips = {k: v for k, v in results.items() if v > 0}
    total_kb = sum(ok_clips.values()) / 1024
    manifest = {
        "narratorVoice": NARRATOR_VOICE,
        "quadmaxVoice": QUADMAX_VOICE,
        "clipCount": len(ok_clips),
        "expectedCount": total,
        "totalKb": round(total_kb, 1),
        "clips": ok_clips,
    }
    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"[DONE] {len(ok_clips)}/{total} MP3 clips ready ({total_kb:.1f} KB total)", flush=True)

if __name__ == "__main__":
    asyncio.run(main())
