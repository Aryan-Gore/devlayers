package com.componentlibrary.account.mail;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Hands mail to a small background pool, so a slow SMTP server never makes a request slow (and the response time of
 * "forgot password" does not reveal whether an account exists). With app.mail.async=false (tests) the work runs on
 * the calling thread.
 */
@Component
public class MailDispatcher implements DisposableBean {

    private static final Logger log = LoggerFactory.getLogger(MailDispatcher.class);

    private final ExecutorService executor;

    public MailDispatcher(@Value("${app.mail.async:true}") boolean async) {
        if (async) {
            AtomicInteger counter = new AtomicInteger();
            ThreadFactory threads = task -> {
                Thread thread = new Thread(task, "mail-sender-" + counter.incrementAndGet());
                thread.setDaemon(true);
                return thread;
            };
            this.executor = new ThreadPoolExecutor(1, 2, 60, TimeUnit.SECONDS, new ArrayBlockingQueue<>(200), threads);
        } else {
            this.executor = null;
        }
    }

    public void dispatch(Runnable task) {
        if (executor == null) {
            task.run();
            return;
        }
        try {
            executor.execute(task);
        } catch (RejectedExecutionException ex) {
            log.warn("The mail queue is full: one message was dropped.");
        }
    }

    @Override
    public void destroy() {
        if (executor != null) {
            executor.shutdown();
        }
    }
}
