package com.componentlibrary.account;

import com.componentlibrary.dto.response.AccountResponses;
import com.componentlibrary.dto.response.ComponentResponse;
import com.componentlibrary.dto.response.PageResponse;
import com.componentlibrary.dto.response.PaginationResponse;
import com.componentlibrary.entity.Component;
import com.componentlibrary.entity.ComponentStatus;
import com.componentlibrary.entity.User;
import com.componentlibrary.entity.UserFavorite;
import com.componentlibrary.exception.InvalidRequestException;
import com.componentlibrary.exception.ResourceNotFoundException;
import com.componentlibrary.exception.UnauthorizedException;
import com.componentlibrary.mapper.ComponentMapper;
import com.componentlibrary.repository.ComponentRepository;
import com.componentlibrary.repository.UserFavoriteRepository;
import com.componentlibrary.repository.UserRepository;
import com.componentlibrary.security.AuthUser;
import com.componentlibrary.validation.CatalogRules;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Saved components, kept in the account so they follow the person across devices. The frontend merges the old
 * browser-only favorites into the account once after sign-in, using the same add call (it is idempotent).
 */
@Service
public class FavoriteService {

    public static final int MAX_FAVORITES = 500;
    private static final int DEFAULT_SIZE = 12;
    private static final int MAX_SIZE = 50;

    private final UserFavoriteRepository favorites;
    private final ComponentRepository components;
    private final UserRepository users;
    private final ComponentMapper mapper;

    public FavoriteService(UserFavoriteRepository favorites, ComponentRepository components, UserRepository users,
                           ComponentMapper mapper) {
        this.favorites = favorites;
        this.components = components;
        this.users = users;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public PageResponse<ComponentResponse> list(AuthUser user, Integer page, Integer size) {
        int pageNumber = page == null ? 0 : page;
        if (pageNumber < 0 || pageNumber > 100_000) {
            throw new InvalidRequestException("page must be between 0 and 100000");
        }
        int pageSize = size == null ? DEFAULT_SIZE : size;
        if (pageSize < 1) {
            throw new InvalidRequestException("size must be at least 1");
        }
        pageSize = Math.min(pageSize, MAX_SIZE);
        Page<Component> result = favorites.findComponents(user.id(), PageRequest.of(pageNumber, pageSize));
        List<ComponentResponse> data = result.getContent().stream()
                .map(component -> mapper.toResponse(component, ComponentMapper.CodeLevel.PREVIEW)).toList();
        return new PageResponse<>(data, new PaginationResponse(result.getNumber(), result.getNumber() + 1,
                result.getSize(), result.getTotalElements(), result.getTotalPages(), result.hasNext(), result.hasPrevious()));
    }

    @Transactional(readOnly = true)
    public AccountResponses.FavoriteIds ids(AuthUser user) {
        return new AccountResponses.FavoriteIds(favorites.findComponentIds(user.id()));
    }

    /**
     * Saves a published component. Saving something already saved is not an error. Deliberately NOT one big
     * transaction: when two requests race, the unique key rejects the second insert and that must not poison a
     * surrounding transaction (each repository call below runs in its own).
     */
    public void add(AuthUser user, String componentId) {
        Component component = published(componentId);
        if (favorites.existsByUser_IdAndComponent_Id(user.id(), component.getId())) {
            return;
        }
        if (favorites.countByUser_Id(user.id()) >= MAX_FAVORITES) {
            throw new InvalidRequestException("You can save at most " + MAX_FAVORITES + " components.");
        }
        User owner = users.findById(user.id()).orElseThrow(() -> new UnauthorizedException("Your session has expired."));
        try {
            favorites.saveAndFlush(new UserFavorite(owner, component));
        } catch (DataIntegrityViolationException ex) {
            // two requests saved the same component at once: the unique key kept one, which is what was asked
        }
    }

    /** Removes a saved component. Removing something that is not saved is not an error. */
    @Transactional
    public void remove(AuthUser user, String componentId) {
        Component component = components.findByExternalId(clean(componentId)).orElse(null);
        if (component != null) {
            favorites.deleteFavorite(user.id(), component.getId());
        }
    }

    private Component published(String componentId) {
        return components.findByExternalId(clean(componentId))
                .filter(component -> component.getStatus() == ComponentStatus.PUBLISHED)
                .orElseThrow(() -> new ResourceNotFoundException("Component not found"));
    }

    private static String clean(String componentId) {
        String id = componentId == null ? "" : componentId.trim();
        if (!CatalogRules.PUBLIC_ID.matcher(id).matches()) {
            throw new ResourceNotFoundException("Component not found");
        }
        return id;
    }
}
