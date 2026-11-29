from slowapi import Limiter
from slowapi.util import get_remote_address

# In-memory by default; set a shared storage (e.g. Redis) when running several replicas.
limiter = Limiter(key_func=get_remote_address)
