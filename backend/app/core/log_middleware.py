import time
from app.core.database import async_session
from app.models.system_log import SystemLog


async def log_request(request, call_next):
    start = time.time()
    response = await call_next(request)
    elapsed_ms = int((time.time() - start) * 1000)

    try:
        from app.core.config import settings
        if settings.TESTING:
            return response

        user_id = None
        try:
            from app.api.deps import get_current_user_id
            auth = request.headers.get("Authorization", "")
            if auth.startswith("Bearer "):
                from app.core.security import decode_access_token
                payload = decode_access_token(auth[7:])
                if payload:
                    user_id = payload.get("sub")
        except Exception:
            pass

        async with async_session() as db:
            log = SystemLog(
                user_id=user_id,
                method=request.method,
                path=request.url.path,
                status_code=response.status_code,
                elapsed_ms=elapsed_ms,
            )
            db.add(log)
            await db.commit()
    except Exception:
        pass

    return response
