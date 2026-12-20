from rq import Worker
from .run import queue

if __name__ == "__main__":
    q = queue()
    Worker([q], connection=q.connection).work()
