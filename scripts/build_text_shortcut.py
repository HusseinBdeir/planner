"""Build zero-secret iOS Text-to-Plan.shortcut for Planner PWA."""
import json
import os
import plistlib
import re
import urllib.request

SCRIPTS_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(SCRIPTS_DIR)
ASSETS_DIR = os.path.join(REPO_ROOT, "assets")
SHORTCUT_OUT = os.path.join(ASSETS_DIR, "Text-to-Plan.shortcut")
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


def main():
    u_token_txt = "A10B2C3D-4E5F-4A6B-8C7D-9E0F1A2B3C4D"  # secret-scan: allow
    u_ask_txt = "B20C3D4E-5F6A-4B7C-9D8E-0F1A2B3C4D5E"  # secret-scan: allow
    u_post = "D40E5F6A-7B8C-4D9E-BF0A-2B3C4D5E6F7A"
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
                "Text": "Paste your scoped Planner Text-to-Plan token from Planner -> Text / Siri Setup:",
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
                                {
                                    "WFItemType": 0,
                                    "WFKey": {
                                        "Value": {"string": "op"},
                                        "WFSerializationType": "WFTextTokenString",
                                    },
                                    "WFValue": {
                                        "Value": {"string": "ingest_text"},
                                        "WFSerializationType": "WFTextTokenString",
                                    },
                                },
                                {
                                    "WFItemType": 0,
                                    "WFKey": {
                                        "Value": {"string": "ingestToken"},
                                        "WFSerializationType": "WFTextTokenString",
                                    },
                                    "WFValue": token_str(
                                        ph,
                                        [
                                            {
                                                "OutputUUID": u_token_txt,
                                                "OutputName": "Text",
                                                "Type": "ActionOutput",
                                            }
                                        ],
                                    ),
                                },
                                {
                                    "WFItemType": 0,
                                    "WFKey": {
                                        "Value": {"string": "text"},
                                        "WFSerializationType": "WFTextTokenString",
                                    },
                                    "WFValue": token_str(
                                        ph,
                                        [
                                            {
                                                "OutputUUID": u_ask_txt,
                                                "OutputName": "Provided Input",
                                                "Type": "ActionOutput",
                                            }
                                        ],
                                    ),
                                },
                            ]
                        },
                        "WFSerializationType": "WFDictionaryFieldValue",
                    },
                },
            },
            {
                "WFWorkflowActionIdentifier": "is.workflow.actions.notification",
                "WFWorkflowActionParameters": {
                    "UUID": u_notif,
                    "WFNotificationActionTitle": "Sent to Planner",
                    "WFNotificationActionBody": "Planner scheduled your text and will push a confirmation summary.",
                },
            },
        ],
    }

    xml_bytes = plistlib.dumps(wf, fmt=plistlib.FMT_XML)
    assert not re.search(rb"pln_ing_[0-9a-f]{16,}", xml_bytes)
    assert STORE_URL.encode("utf-8") in xml_bytes
    os.makedirs(ASSETS_DIR, exist_ok=True)

    try:
        req = urllib.request.Request(
            "https://hubsign.routinehub.services/sign",
            data=json.dumps(
                {
                    "shortcutName": "Text to Plan",
                    "shortcut": xml_bytes.decode("utf-8"),
                }
            ).encode("utf-8"),
            headers={"Content-Type": "application/json", "User-Agent": "cherri/1.0"},
        )
        signed = urllib.request.urlopen(req, timeout=25).read()
        assert signed[:4] == b"AEA1", f"Unexpected header: {signed[:4]}"
        with open(SHORTCUT_OUT, "wb") as f:
            f.write(signed)
        print(f"Signed Text-to-Plan.shortcut ({len(signed)} bytes, AEA1) -> {SHORTCUT_OUT}")
    except Exception as exc:
        with open(SHORTCUT_OUT, "wb") as f:
            f.write(xml_bytes)
        print(f"Saved unsigned Text-to-Plan.shortcut ({len(xml_bytes)} bytes, fallback: {exc}) -> {SHORTCUT_OUT}")


if __name__ == "__main__":
    main()
