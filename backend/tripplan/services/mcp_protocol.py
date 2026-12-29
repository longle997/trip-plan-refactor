from json import dumps

from pydantic import ValidationError

from ..models.agent import AgentError, CONTRACT_VERSION
from .agent import AgentService, catch_agent

PROTOCOL = "2025-03-26"
SUPPORTED = {"2025-03-26", "2025-06-18"}
PUBLIC_TOOLS = {"search_locations", "get_location_details", "estimate_route"}
PROTECTED_TOOLS = {
    "get_profile", "get_my_trips", "get_trip_details", "prepare_trip_draft",
    "get_draft_status", "create_trip", "get_operation_status",
}

TOOLS = [
    {
        "name": "search_locations",
        "description": "Search the curated Go-Mates location catalog for a destination. Results are editorial, not live popularity.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "destination": {"type": "string", "minLength": 1, "maxLength": 80},
                "query": {"type": "string", "maxLength": 160},
                "category": {"type": "string", "enum": ["cafe", "food", "attraction", "lodging", "market", "nature", "other"]},
                "preferredTags": {"type": "array", "maxItems": 8, "items": {"type": "string", "maxLength": 40}},
                "limit": {"type": "integer", "minimum": 1, "maximum": 20, "default": 5},
                "cursor": {"type": ["string", "null"]},
            },
            "required": ["destination"],
            "additionalProperties": False,
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "get_location_details",
        "description": "Return one catalog location by Go-Mates id.",
        "inputSchema": {
            "type": "object",
            "properties": {"id": {"type": "string", "minLength": 1, "maxLength": 80}},
            "required": ["id"],
            "additionalProperties": False,
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "estimate_route",
        "description": "Estimate driving, bike, or foot distance in km between confirmed lat,lng pins using OSRM.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "pins": {"type": "array", "minItems": 2, "maxItems": 40, "items": {"type": "string"}},
                "profile": {"type": "string", "enum": ["driving", "bike", "foot"], "default": "driving"},
            },
            "required": ["pins"],
            "additionalProperties": False,
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "get_profile",
        "description": "Return the linked traveler's display name. Requires a Go-Mates account.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "get_my_trips",
        "description": "List trips the linked traveler owns or can edit.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "limit": {"type": "integer", "minimum": 1, "maximum": 50, "default": 20},
                "cursor": {"type": ["string", "null"]},
            },
            "additionalProperties": False,
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "get_trip_details",
        "description": "Return a minimal itinerary for a trip the traveler can access. Omits members, finance, polls, and photos.",
        "inputSchema": {
            "type": "object",
            "properties": {"tripId": {"type": "string", "format": "uuid"}},
            "required": ["tripId"],
            "additionalProperties": False,
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "prepare_trip_draft",
        "description": "Save an itinerary draft for website approval. Does not create a trip.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "itinerary": {"type": "object"},
                "draftId": {"type": "string", "format": "uuid"},
            },
            "required": ["itinerary"],
            "additionalProperties": False,
        },
        "annotations": {"readOnlyHint": False},
    },
    {
        "name": "get_draft_status",
        "description": "Return the current approval state of a draft owned by the traveler.",
        "inputSchema": {
            "type": "object",
            "properties": {"draftId": {"type": "string", "format": "uuid"}},
            "required": ["draftId"],
            "additionalProperties": False,
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "create_trip",
        "description": "Commit an approved draft to a trip. Requires website approval of that revision. Idempotent on operationId.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "draftId": {"type": "string", "format": "uuid"},
                "revision": {"type": "integer", "minimum": 1},
                "operationId": {"type": "string", "format": "uuid"},
            },
            "required": ["draftId", "revision", "operationId"],
            "additionalProperties": False,
        },
        "annotations": {"readOnlyHint": False},
    },
    {
        "name": "get_operation_status",
        "description": "Return the commit receipt for an operation owned by the traveler.",
        "inputSchema": {
            "type": "object",
            "properties": {"operationId": {"type": "string", "format": "uuid"}},
            "required": ["operationId"],
            "additionalProperties": False,
        },
        "annotations": {"readOnlyHint": True},
    },
]


def rpc_error(rpc_id, code: int, message: str) -> dict:
    return {"jsonrpc": "2.0", "id": rpc_id, "error": {"code": code, "message": message}}


def rpc_result(rpc_id, result) -> dict:
    return {"jsonrpc": "2.0", "id": rpc_id, "result": result}


def _tool_content(payload: dict) -> dict:
    return {
        "content": [{"type": "text", "text": dumps(payload, ensure_ascii=False)}],
        "structuredContent": payload,
        "isError": payload.get("status") == "error",
    }


async def dispatch(body, service: AgentService, user, maps_client) -> tuple[int, dict | None, bool]:
    """Return HTTP status, JSON-RPC payload (or None for notifications), and whether auth is required."""
    if not isinstance(body, dict) or body.get("jsonrpc") != "2.0":
        return 200, rpc_error(None, -32600, "Invalid Request"), False
    rpc_id = body.get("id")
    method = body.get("method")
    params = body.get("params") if isinstance(body.get("params"), dict) else {}
    if rpc_id is None and isinstance(method, str) and method.startswith("notifications/"):
        return 202, None, False
    if method == "initialize":
        requested = params.get("protocolVersion") if isinstance(params, dict) else None
        version = requested if requested in SUPPORTED else PROTOCOL
        return 200, rpc_result(rpc_id, {
            "protocolVersion": version,
            "capabilities": {"tools": {"listChanged": False}},
            "serverInfo": {"name": "go-mates", "version": CONTRACT_VERSION},
            "instructions": "Public catalog tools work without an account. Creating a trip requires linking and a website approval of the draft.",
        }), False
    if method == "ping":
        return 200, rpc_result(rpc_id, {}), False
    if method == "tools/list":
        return 200, rpc_result(rpc_id, {"tools": TOOLS}), False
    if method == "tools/call":
        name = params.get("name") if isinstance(params, dict) else None
        arguments = params.get("arguments") if isinstance(params, dict) else {}
        if not isinstance(name, str) or name not in PUBLIC_TOOLS | PROTECTED_TOOLS:
            return 200, rpc_result(rpc_id, _tool_content(catch_agent(
                AgentError("VALIDATION_ERROR", "Unknown tool."),
            ))), False
        if name in PROTECTED_TOOLS and user is None:
            return 401, rpc_error(rpc_id, -32001, "Authorization required."), True
        if not isinstance(arguments, dict):
            arguments = {}
        try:
            payload = await _call_tool(name, arguments, service, user, maps_client)
        except AgentError as error:
            payload = catch_agent(error)
        except ValidationError as error:
            payload = catch_agent(AgentError("VALIDATION_ERROR", error.errors()[0]["msg"]))
        return 200, rpc_result(rpc_id, _tool_content(payload)), False
    return 200, rpc_error(rpc_id, -32601, "Method not found"), False


async def _call_tool(name: str, arguments: dict, service: AgentService, user, maps_client) -> dict:
    if name == "search_locations":
        return service.search_locations(arguments)
    if name == "get_location_details":
        return service.get_location_details(arguments)
    if name == "estimate_route":
        return await service.estimate_route(arguments, maps_client)
    if name == "get_profile":
        return service.get_profile(user)
    if name == "get_my_trips":
        return service.get_my_trips(user, arguments)
    if name == "get_trip_details":
        return service.get_trip_details(user, arguments)
    if name == "prepare_trip_draft":
        return service.prepare_trip_draft(user, arguments)
    if name == "get_draft_status":
        return service.get_draft_status(user, arguments)
    if name == "create_trip":
        return service.create_trip(user, arguments)
    return service.get_operation_status(user, arguments)
