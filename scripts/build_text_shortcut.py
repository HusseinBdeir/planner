"""Build zero-secret iOS Text-to-Plan.shortcut and Voice-to-Plan.shortcut for Planner PWA."""
import json
import os
import plistlib
import re
import urllib.request

SCRIPTS_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(SCRIPTS_DIR)
ASSETS_DIR = os.path.join(REPO_ROOT, "assets")
TEXT_SHORTCUT_OUT = os.path.join(ASSETS_DIR, "Text-to-Plan.shortcut")
VOICE_SHORTCUT_OUT = os.path.join(ASSETS_DIR, "Voice-to-Plan.shortcut")
STORE_URL = "https://theo-edge-relay.husseinbdeir.workers.dev/store"


def token_str(template, var_list):
    ph = "\ufffc"
    atts = {}
    idx = 0
    for att_obj in var_list:
        pos = template.index(ph, idx)
        atts[f"{{{pos}, 1}}"] = att_obj
        idx = pos + 1
    return {
        "Value": {"string": template, "attachmentsByRange": atts},
        "WFSerializationType": "WFTextTokenString",
    }


def json_kv_str(key, val_obj):
    return {
        "WFItemType": 0,
        "WFKey": {
            "Value": {"string": key},
            "WFSerializationType": "WFTextTokenString",
        },
        "WFValue": val_obj,
    }


def plain_str(val):
    return {
        "Value": {"string": val},
        "WFSerializationType": "WFTextTokenString",
    }


def sign_and_save(wf, shortcut_name, out_path):
    xml_bytes = plistlib.dumps(wf, fmt=plistlib.FMT_XML)
    assert not re.search(rb"pln_ing_[0-9a-f]{16,}", xml_bytes)
    assert STORE_URL.encode("utf-8") in xml_bytes
    os.makedirs(ASSETS_DIR, exist_ok=True)
    req = urllib.request.Request(
        "https://hubsign.routinehub.services/sign",
        data=json.dumps(
            {
                "shortcutName": shortcut_name,
                "shortcut": xml_bytes.decode("utf-8"),
            }
        ).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "cherri/1.0"},
    )
    signed = urllib.request.urlopen(req, timeout=25).read()
    assert signed[:4] == b"AEA1", f"Unexpected header for {shortcut_name}: {signed[:4]}"
    with open(out_path, "wb") as f:
        f.write(signed)
    print(f"Signed {shortcut_name} ({len(signed)} bytes, AEA1) -> {out_path}")


def build_text_shortcut():
    u_token_txt = "A10B2C3D-4E5F-4A6B-8C7D-9E0F1A2B3C4D"  # secret-scan: allow
    u_ask_txt = "B20C3D4E-5F6A-4B7C-9D8E-0F1A2B3C4D5E"  # secret-scan: allow
    u_post = "D40E5F6A-7B8C-4D9E-BF0A-2B3C4D5E6F7A"
    u_sum = "C30D4E5F-6A7B-4C8D-9E0F-1A2B3C4D5E6F"
    u_notif = "E50F6A7B-8C9D-4E0F-8A1B-3C4D5E6F7A8B"
    ph = "\ufffc"

    wf = {
        "WFWorkflowClientVersion": "2700.0.4",
        "WFWorkflowMinimumClientVersion": 900,
        "WFWorkflowMinimumClientVersionString": "900",
        "WFWorkflowHasOutputFallback": False,
        "WFWorkflowIcon": {
            "WFWorkflowIconStartColor": 4282601983,
            "WFWorkflowIconGlyphNumber": 59771,
        },
        "WFWorkflowImportQuestions": [
            {
                "ActionIndex": 1,
                "Category": "Parameter",
                "DefaultValue": "",
                "ParameterKey": "WFTextActionText",
                "Text": "Paste your scoped Planner capture token from Planner -> Voice / Siri Setup:",
            }
        ],
        "WFWorkflowInputContentItemClasses": [
            "WFStringContentItem",
            "WFRichTextContentItem",
            "WFURLContentItem",
        ],
        "WFWorkflowTypes": ["ActionExtension", "NCWidget", "Watch"],
        "WFWorkflowActions": [
            {
                "WFWorkflowActionIdentifier": "is.workflow.actions.comment",
                "WFWorkflowActionParameters": {
                    "WFCommentActionText": "Text to Plan: sends any typed, dictated, or shared text to Planner Edge Store (op: ingest_text) using your scoped ingest token."
                },
            },
            {
                "WFWorkflowActionIdentifier": "is.workflow.actions.gettext",
                "WFWorkflowActionParameters": {
                    "UUID": u_token_txt,
                    "WFTextActionText": "",
                },
            },
            {
                "WFWorkflowActionIdentifier": "is.workflow.actions.ask",
                "WFWorkflowActionParameters": {
                    "UUID": u_ask_txt,
                    "WFAskActionPrompt": "What would you like to plan?",
                    "WFInputType": "Text",
                    "WFAskActionDefaultAnswer": {
                        "Value": {
                            "string": ph,
                            "attachmentsByRange": {"{0, 1}": {"Type": "ExtensionInput"}},
                        },
                        "WFSerializationType": "WFTextTokenString",
                    },
                },
            },
            {
                "WFWorkflowActionIdentifier": "is.workflow.actions.downloadurl",
                "WFWorkflowActionParameters": {
                    "UUID": u_post,
                    "WFURL": STORE_URL,
                    "WFHTTPMethod": "POST",
                    "WFHTTPBodyType": "Json",
                    "WFJSONValues": {
                        "Value": {
                            "WFDictionaryFieldValueItems": [
                                json_kv_str("op", plain_str("ingest_text")),
                                json_kv_str(
                                    "ingestToken",
                                    token_str(
                                        ph,
                                        [
                                            {
                                                "OutputUUID": u_token_txt,
                                                "OutputName": "Text",
                                                "Type": "ActionOutput",
                                            }
                                        ],
                                    ),
                                ),
                                json_kv_str(
                                    "text",
                                    token_str(
                                        ph,
                                        [
                                            {
                                                "OutputUUID": u_ask_txt,
                                                "OutputName": "Provided Input",
                                                "Type": "ActionOutput",
                                            }
                                        ],
                                    ),
                                ),
                            ]
                        },
                        "WFSerializationType": "WFDictionaryFieldValue",
                    },
                },
            },
            {
                "WFWorkflowActionIdentifier": "is.workflow.actions.getvalueforkey",
                "WFWorkflowActionParameters": {
                    "UUID": u_sum,
                    "WFDictionaryKey": "summary",
                    "WFInput": {
                        "Value": {
                            "OutputUUID": u_post,
                            "OutputName": "Contents of URL",
                            "Type": "ActionOutput",
                        },
                        "WFSerializationType": "WFTextTokenAttachment",
                    },
                },
            },
            {
                "WFWorkflowActionIdentifier": "is.workflow.actions.notification",
                "WFWorkflowActionParameters": {
                    "UUID": u_notif,
                    "WFNotificationActionTitle": "Sent to Planner",
                    "WFNotificationActionBody": token_str(
                        ph,
                        [
                            {
                                "OutputUUID": u_sum,
                                "OutputName": "Dictionary Value",
                                "Type": "ActionOutput",
                            }
                        ],
                    ),
                },
            },
        ],
    }
    sign_and_save(wf, "Text to Plan", TEXT_SHORTCUT_OUT)


def build_voice_shortcut():
    u_token_txt = "F10A2B3C-4D5E-4F6A-8B7C-9D0E1F2A3B4C"  # secret-scan: allow
    u_rec_audio = "F20B3C4D-5E6F-4A7B-9C8D-0E1F2A3B4C5D"
    u_b64 = "F30C4D5E-6F7A-4B8C-AD9E-1F2A3B4C5D6E"
    u_post = "F40D5E6F-7A8B-4C9D-BE0F-2A3B4C5D6E7F"
    u_sum = "F50E6F7A-8B9C-4D0E-9F1A-3B4C5D6E7F8A"
    u_notif = "F60F7A8B-9C0D-4E1F-8A2B-4C5D6E7F8A9B"
    ph = "\ufffc"

    wf = {
        "WFWorkflowClientVersion": "2700.0.4",
        "WFWorkflowMinimumClientVersion": 900,
        "WFWorkflowMinimumClientVersionString": "900",
        "WFWorkflowHasOutputFallback": False,
        "WFWorkflowIcon": {
            "WFWorkflowIconStartColor": 4282601983,
            "WFWorkflowIconGlyphNumber": 59796,
        },
        "WFWorkflowImportQuestions": [
            {
                "ActionIndex": 1,
                "Category": "Parameter",
                "DefaultValue": "",
                "ParameterKey": "WFTextActionText",
                "Text": "Paste your scoped Planner capture token from Planner -> Voice / Siri Setup:",
            }
        ],
        "WFWorkflowInputContentItemClasses": [
            "WFAVAssetContentItem",
            "WFGenericFileContentItem",
        ],
        "WFWorkflowTypes": ["ActionExtension", "NCWidget", "Watch"],
        "WFWorkflowActions": [
            {
                "WFWorkflowActionIdentifier": "is.workflow.actions.comment",
                "WFWorkflowActionParameters": {
                    "WFCommentActionText": "Voice to Plan: records an audio note, transcribes bilingual EN + Lebanese Arabic on Cloudflare Workers AI Whisper (op: ingest_voice), and files plans."
                },
            },
            {
                "WFWorkflowActionIdentifier": "is.workflow.actions.gettext",
                "WFWorkflowActionParameters": {
                    "UUID": u_token_txt,
                    "WFTextActionText": "",
                },
            },
            {
                "WFWorkflowActionIdentifier": "is.workflow.actions.recordaudio",
                "WFWorkflowActionParameters": {
                    "UUID": u_rec_audio,
                    "WFRecordingStart": "Immediately",
                    "WFRecordingEnd": "On Tap",
                    "WFRecordingCompression": "Normal",
                },
            },
            {
                "WFWorkflowActionIdentifier": "is.workflow.actions.base64encode",
                "WFWorkflowActionParameters": {
                    "UUID": u_b64,
                    "WFEncodeMode": "Encode",
                    "WFBase64LineBreakMode": "None",
                    "WFInput": {
                        "Value": {
                            "OutputUUID": u_rec_audio,
                            "OutputName": "Recorded Audio",
                            "Type": "ActionOutput",
                        },
                        "WFSerializationType": "WFTextTokenAttachment",
                    },
                },
            },
            {
                "WFWorkflowActionIdentifier": "is.workflow.actions.downloadurl",
                "WFWorkflowActionParameters": {
                    "UUID": u_post,
                    "WFURL": STORE_URL,
                    "WFHTTPMethod": "POST",
                    "WFHTTPBodyType": "Json",
                    "WFJSONValues": {
                        "Value": {
                            "WFDictionaryFieldValueItems": [
                                json_kv_str("op", plain_str("ingest_voice")),
                                json_kv_str(
                                    "ingestToken",
                                    token_str(
                                        ph,
                                        [
                                            {
                                                "OutputUUID": u_token_txt,
                                                "OutputName": "Text",
                                                "Type": "ActionOutput",
                                            }
                                        ],
                                    ),
                                ),
                                json_kv_str("mime", plain_str("audio/mp4")),
                                json_kv_str(
                                    "audioB64",
                                    token_str(
                                        ph,
                                        [
                                            {
                                                "OutputUUID": u_b64,
                                                "OutputName": "Base64 Encoded",
                                                "Type": "ActionOutput",
                                            }
                                        ],
                                    ),
                                ),
                            ]
                        },
                        "WFSerializationType": "WFDictionaryFieldValue",
                    },
                },
            },
            {
                "WFWorkflowActionIdentifier": "is.workflow.actions.getvalueforkey",
                "WFWorkflowActionParameters": {
                    "UUID": u_sum,
                    "WFDictionaryKey": "summary",
                    "WFInput": {
                        "Value": {
                            "OutputUUID": u_post,
                            "OutputName": "Contents of URL",
                            "Type": "ActionOutput",
                        },
                        "WFSerializationType": "WFTextTokenAttachment",
                    },
                },
            },
            {
                "WFWorkflowActionIdentifier": "is.workflow.actions.notification",
                "WFWorkflowActionParameters": {
                    "UUID": u_notif,
                    "WFNotificationActionTitle": "Voice Note Planned",
                    "WFNotificationActionBody": token_str(
                        ph,
                        [
                            {
                                "OutputUUID": u_sum,
                                "OutputName": "Dictionary Value",
                                "Type": "ActionOutput",
                            }
                        ],
                    ),
                },
            },
        ],
    }
    sign_and_save(wf, "Voice to Plan", VOICE_SHORTCUT_OUT)


def main():
    build_text_shortcut()
    build_voice_shortcut()


if __name__ == "__main__":
    main()
