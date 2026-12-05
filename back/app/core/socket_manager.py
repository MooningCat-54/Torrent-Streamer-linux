import socketio

sio = socketio.AsyncServer(async_mode="asgi", cors_allowed_origins="*")

@sio.event
async def connect(sid, environ):
    print(f"Socket bağlandı: {sid}")

@sio.event
async def disconnect(sid):
    print(f"Socket ayrıldı: {sid}")
    if "tv-room" in sio.rooms(sid):
        other_tvs = [
            participant
            for participant, _ in sio.manager.get_participants("/", "tv-room")
            if participant != sid
        ]
        await sio.emit("tv-status", {"connected": bool(other_tvs)}, room="remote-room")

@sio.on("join-room")
async def handle_join_room(sid, room_name: str):
    if room_name not in {"tv-room", "remote-room"}:
        return False
    await sio.enter_room(sid, room_name)
    print(f"{sid} odaya katıldı: {room_name}")
    if room_name == "tv-room":
        await sio.emit("tv-status", {"connected": True}, room="remote-room")
    elif list(sio.manager.get_participants("/", "tv-room")):
        await sio.emit("tv-status", {"connected": True}, to=sid)
    else:
        await sio.emit("tv-status", {"connected": False}, to=sid)
    return True

@sio.on("send-to-tv")
async def handle_send_to_tv(sid, data: dict):
    await sio.emit("play-media", data, room="tv-room")

@sio.on("tv-command")
async def handle_tv_command(sid, command: dict):
    await sio.emit("execute-command", command, room="tv-room")